from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.api import finance as finance_api
from app.auth.dependencies import get_current_user, get_db
from app.database import Base
from app.models import Bill, Notification, OutboxEvent, Payment, SavingsGoal, User
from app.config import settings
from app.services import razorpay


def make_client(monkeypatch, payment_provider="manual"):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    db = factory()
    owner = User(full_name="Finance Test", email="finance@example.test", hashed_password="test-only")
    other = User(full_name="Other Test", email="other-finance@example.test", hashed_password="test-only")
    db.add_all([owner, other])
    db.commit()
    now = datetime.now(timezone.utc)
    bill = Bill(user_id=owner.id, bill_name="Power", bill_type="electricity", provider="Grid",
                amount=1250, due_date=now + timedelta(days=3), is_paid=False)
    other_bill = Bill(user_id=other.id, bill_name="Private bill", bill_type="water", provider="Water",
                      amount=500, due_date=now + timedelta(days=5), is_paid=False)
    goal = SavingsGoal(user_id=owner.id, goal_name="Laptop", target_amount=50000, saved_amount=10000, status="active")
    db.add_all([bill, other_bill, goal])
    db.commit()
    owner_id = owner.id
    app = FastAPI()
    app.include_router(finance_api.router)
    app.dependency_overrides[get_current_user] = lambda: db.query(User).filter(User.id == owner_id).one()
    app.dependency_overrides[get_db] = lambda: factory()
    monkeypatch.setattr(finance_api.redis_client, "delete", lambda key: 1)
    monkeypatch.setattr(finance_api.settings, "PAYMENT_PROVIDER", payment_provider)
    return engine, factory, db, owner, other_bill, bill, goal, TestClient(app)


def test_bill_creation_persists_owned_record_and_outbox_event(monkeypatch):
    engine, factory, db, owner, _, _, _, client = make_client(monkeypatch)
    try:
        response = client.post("/bills/", json={
            "bill_name": "Internet", "bill_type": "internet", "provider": "Fictional ISP",
            "amount": 899.50, "due_date": (datetime.now(timezone.utc) + timedelta(days=4)).isoformat(),
        })
        assert response.status_code == 201
        created = response.json()
        assert created["user_id"] == owner.id
        assert created["amount"] == 899.5
        with factory() as check:
            assert check.query(OutboxEvent).filter_by(event_type="bill_created", user_id=owner.id).count() == 1
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_payment_idempotency_and_cross_user_bill_protection(monkeypatch):
    engine, factory, db, owner, other_bill, bill, _, client = make_client(monkeypatch)
    try:
        payload = {"bill_id": bill.id, "amount": 1250, "payment_method": "manual", "idempotency_key": "test-payment-001"}
        foreign = client.post("/payments/", json={**payload, "bill_id": other_bill.id})
        assert foreign.status_code == 404
        first = client.post("/payments/", json=payload)
        second = client.post("/payments/", json=payload)
        assert first.status_code == second.status_code == 201
        assert first.json()["payment_status"] == "pending"
        assert first.json()["id"] == second.json()["id"]
        with factory() as check:
            assert check.query(Payment).filter_by(user_id=owner.id).count() == 1
            assert check.query(OutboxEvent).filter_by(event_type="payment_created", user_id=owner.id).count() == 1
            assert check.query(Bill).filter_by(id=bill.id).one().is_paid is False
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_savings_contribution_is_capped_and_event_is_atomic(monkeypatch):
    engine, factory, db, owner, _, _, goal, client = make_client(monkeypatch)
    try:
        response = client.post(f"/savings-goals/{goal.id}/contributions", json={"amount": 50000})
        assert response.status_code == 200
        assert response.json()["saved_amount"] == 50000
        assert response.json()["status"] == "completed"
        with factory() as check:
            assert check.query(OutboxEvent).filter_by(event_type="savings_goal_progressed", user_id=owner.id).count() == 1
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_razorpay_checkout_stays_pending_until_signed_webhook(monkeypatch):
    engine, factory, db, owner, _, bill, _, client = make_client(monkeypatch, "razorpay")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_key")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", "rzp_test_secret")
    monkeypatch.setattr(settings, "RAZORPAY_WEBHOOK_SECRET", "webhook-test-secret")

    class ProviderResponse:
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def read(self): return b'{"id":"plink_test_123","short_url":"https://rzp.test/pay/123"}'

    monkeypatch.setattr(razorpay, "urlopen", lambda request, timeout: ProviderResponse())
    try:
        created = client.post("/payments/", json={
            "bill_id": bill.id, "amount": 1250, "payment_method": "online",
            "idempotency_key": "razorpay-test-001",
        })
        assert created.status_code == 201
        assert created.json()["payment_status"] == "pending"
        assert created.json()["checkout_url"] == "https://rzp.test/pay/123"
        body = json.dumps({
            "event": "payment_link.paid",
            "payload": {
                "payment_link": {"entity": {
                    "id": "plink_test_123", "amount_paid": 125000, "currency": "INR",
                }},
                "payment": {"entity": {"id": "pay_test_123"}},
            },
        }, separators=(",", ":")).encode()
        signature = hmac.new(b"webhook-test-secret", body, hashlib.sha256).hexdigest()
        response = client.post("/payments/webhooks/razorpay", content=body,
                               headers={"X-Razorpay-Signature": signature, "Content-Type": "application/json"})
        assert response.status_code == 200
        assert response.json()["processed"] is True
        with factory() as check:
            payment = check.query(Payment).one()
            assert payment.payment_status == "successful"
            assert payment.transaction_id == "pay_test_123"
            assert check.query(Bill).filter_by(id=bill.id).one().is_paid is True
            event_count = check.query(OutboxEvent).count()
            notification_count = check.query(Notification).count()
        duplicate = client.post("/payments/webhooks/razorpay", content=body,
                                headers={"X-Razorpay-Signature": signature, "Content-Type": "application/json"})
        assert duplicate.status_code == 200
        with factory() as check:
            assert check.query(OutboxEvent).count() == event_count
            assert check.query(Notification).count() == notification_count
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()
