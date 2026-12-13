from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.api import notifications as notification_api
from app.auth.dependencies import get_current_user, get_db
from app.database import Base
from app.models import Bill, Notification, NotificationDelivery, NotificationPreference, PushDevice, SavingsGoal, Subscription, User
from app.services import notifications as service


@pytest.fixture
def database(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    monkeypatch.setattr(service, "SessionLocal", factory)
    db = factory()
    users = [User(full_name=f"Demo User {i}", email=f"demo{i}@example.test", hashed_password="argon-hash") for i in (1, 2)]
    db.add_all(users)
    db.commit()
    yield db, factory, users
    db.close()
    Base.metadata.drop_all(engine)
    engine.dispose()


def test_scheduler_creates_time_zone_aware_reminders_once_and_skips_paid(database):
    db, factory, users = database
    user = users[0]
    now = datetime.now(timezone.utc)
    db.add_all([
        Bill(user_id=user.id, bill_name="Electricity", bill_type="electricity", provider="Grid Co", amount=1850, due_date=now + timedelta(days=3), is_paid=False),
        Bill(user_id=user.id, bill_name="Already paid", bill_type="water", amount=100, due_date=now + timedelta(days=1), is_paid=True),
        Subscription(user_id=user.id, service_name="Streambox", amount=649, billing_cycle="monthly", next_billing_date=now + timedelta(days=1), is_active=True),
        SavingsGoal(user_id=user.id, goal_name="Laptop", target_amount=100000, saved_amount=35000, target_date=now + timedelta(days=3), status="active"),
    ])
    db.commit()

    service.run_scheduled_notifications()
    first_count = db.query(Notification).count()
    service.run_scheduled_notifications()
    assert first_count == 3
    assert db.query(Notification).count() == first_count
    assert db.query(Notification).filter(Notification.title == "Already paid").count() == 0
    assert db.query(Notification).filter(Notification.category == "bill").count() == 1
    assert db.query(Notification).filter(Notification.category == "subscription").count() == 1
    assert db.query(Notification).filter(Notification.category == "savings").count() == 1


def test_savings_milestones_are_idempotent(database):
    db, _, users = database
    user = users[0]
    goal = SavingsGoal(user_id=user.id, goal_name="Camera", target_amount=1000, saved_amount=800, status="active")
    db.add(goal)
    db.commit()
    event = {"event_id": "evt-demo", "event_type": "savings_goal_progressed", "occurred_at": datetime.now(timezone.utc).isoformat(),
             "user_id": user.id, "payload": {"goal_id": goal.id, "saved_amount": 800}}
    service.process_financial_event(event)
    service.process_financial_event(event)
    assert db.query(Notification).filter(Notification.related_entity_id == goal.id).count() == 3


def test_subscription_summary_and_duplicate_warning_are_idempotent(database):
    db, _, users = database
    user = users[0]
    first = Subscription(user_id=user.id, service_name="Streambox", amount=600, billing_cycle="monthly",
                         next_billing_date=datetime.now(timezone.utc) + timedelta(days=20), is_active=True)
    second = Subscription(user_id=user.id, service_name="Streambox", amount=1200, billing_cycle="yearly",
                          next_billing_date=datetime.now(timezone.utc) + timedelta(days=40), is_active=True)
    db.add_all([first, second])
    db.commit()
    event = {"event_id": "subscription-demo", "event_type": "subscription_created", "occurred_at": datetime.now(timezone.utc).isoformat(),
             "user_id": user.id, "payload": {"subscription_id": second.id, "service_name": "Streambox", "amount": 1200}}
    service.process_financial_event(event)
    service.process_financial_event(event)
    rows = db.query(Notification).filter(Notification.category == "subscription").all()
    assert len(rows) == 2
    summary = next(row for row in rows if row.notification_type == "subscription_spend_summary")
    assert "₹700.00 per month" in summary.message
    assert "₹8,400.00 per year" in summary.message


def test_notification_api_user_isolation_and_read_delete(database):
    db, factory, users = database
    own = Notification(user_id=users[0].id, title="Due soon", message="Electricity is due", notification_type="bill_due_3d", category="bill", dedupe_key="a")
    other = Notification(user_id=users[1].id, title="Private", message="Private record", notification_type="payment_pending", category="payment", dedupe_key="b")
    db.add_all([own, other])
    db.commit()

    app = FastAPI()
    app.include_router(notification_api.router)
    app.dependency_overrides[get_current_user] = lambda: users[0]
    app.dependency_overrides[get_db] = lambda: factory()
    with TestClient(app) as client:
        response = client.get("/notifications")
        assert response.status_code == 200
        assert [item["title"] for item in response.json()["items"]] == ["Due soon"]
        assert client.patch(f"/notifications/{own.id}/read").status_code == 200
        assert client.get("/notifications/unread-count").json()["count"] == 0
        assert client.patch(f"/notifications/{other.id}/read").status_code == 404
        assert client.delete(f"/notifications/{other.id}").status_code == 404
        assert client.delete(f"/notifications/{own.id}").status_code == 204


def test_preferences_require_configured_channels_and_valid_timezone(database, monkeypatch):
    _, factory, users = database
    monkeypatch.setattr(notification_api.settings, "SMTP_HOST", None)
    monkeypatch.setattr(notification_api.settings, "SMTP_FROM_EMAIL", None)
    monkeypatch.setattr(notification_api.settings, "EXPO_PUSH_ENABLED", False)
    app = FastAPI()
    app.include_router(notification_api.router)
    app.dependency_overrides[get_current_user] = lambda: users[0]
    app.dependency_overrides[get_db] = lambda: factory()
    base = {"bill_reminders": True, "subscription_alerts": True, "payment_updates": True,
            "savings_milestones": True, "email_enabled": False, "push_enabled": False, "timezone": "Asia/Kolkata"}
    with TestClient(app) as client:
        assert client.put("/notification-preferences", json={**base, "email_enabled": True}).status_code == 503
        assert client.put("/notification-preferences", json={**base, "push_enabled": True}).status_code == 503
        assert client.put("/notification-preferences", json={**base, "timezone": "Mars/Olympus"}).status_code == 422
        response = client.put("/notification-preferences", json=base)
        assert response.status_code == 200
        assert response.json()["timezone"] == "Asia/Kolkata"


def test_push_token_encryption_and_authenticated_registration(database, monkeypatch):
    db, factory, users = database
    from cryptography.fernet import Fernet
    monkeypatch.setattr(service.settings, "PUSH_TOKEN_ENCRYPTION_KEY", Fernet.generate_key().decode())
    monkeypatch.setattr(notification_api.settings, "PUSH_TOKEN_ENCRYPTION_KEY", service.settings.PUSH_TOKEN_ENCRYPTION_KEY)
    monkeypatch.setattr(notification_api.settings, "EXPO_PUSH_ENABLED", True)
    token = "ExpoPushToken[abcdefghijklmnop12345678]"
    ciphertext = service.encrypt_push_token(token)
    assert token not in ciphertext
    assert service.decrypt_push_token(ciphertext) == token

    app = FastAPI()
    app.include_router(notification_api.router)
    app.dependency_overrides[get_current_user] = lambda: users[0]
    app.dependency_overrides[get_db] = lambda: factory()
    with TestClient(app) as client:
        response = client.post("/push-devices", json={"expo_push_token": token, "platform": "android"})
        assert response.status_code == 201
        assert "expo_push_token" not in response.text
        hash_value = response.json()["token_hash"]
        stored = db.query(PushDevice).filter(PushDevice.token_hash == hash_value).one()
        assert token not in stored.token_ciphertext
        assert client.delete(f"/push-devices/{hash_value}").status_code == 204


def test_push_delivery_uses_registered_encrypted_device_and_updates_outbox(database, monkeypatch):
    db, _, users = database
    from cryptography.fernet import Fernet
    monkeypatch.setattr(service.settings, "PUSH_TOKEN_ENCRYPTION_KEY", Fernet.generate_key().decode())
    monkeypatch.setattr(service.settings, "EXPO_PUSH_ENABLED", True)
    user = users[0]
    token = "ExpoPushToken[abcdefghijklmnop12345678]"
    device = PushDevice(user_id=user.id, token_hash=__import__("hashlib").sha256(token.encode()).hexdigest(),
                        token_ciphertext=service.encrypt_push_token(token), platform="ios")
    db.add_all([device, NotificationPreference(user_id=user.id, push_enabled=True)])
    db.commit()
    assert service.add_notification(db, user_id=user.id, title="Reminder", message="Due soon", notification_type="bill_due_1d",
        category="bill", related_entity_id=9, dedupe_key="push-delivery-test")
    db.commit()
    sent_tokens = []
    monkeypatch.setattr(service, "send_expo_push", lambda value, notification: (sent_tokens.append(value) or {"invalid_device": False}))
    assert service.dispatch_notification_deliveries()["sent"] == 1
    delivery = db.query(NotificationDelivery).one()
    assert delivery.channel == "push" and delivery.status == "sent" and delivery.attempts == 1
    assert sent_tokens == [token]


def test_category_preferences_suppress_in_app_and_external_alerts(database):
    db, _, users = database
    db.add(NotificationPreference(user_id=users[0].id, bill_reminders=False, email_enabled=True))
    db.commit()
    assert not service.add_notification(db, user_id=users[0].id, title="Bill due", message="Due today",
        notification_type="bill_due", category="bill", related_entity_id=2, dedupe_key="suppressed")
    assert db.query(Notification).count() == 0
    assert db.query(NotificationDelivery).count() == 0


def test_email_has_html_and_plain_text_and_outbox_retries(database, monkeypatch):
    db, _, users = database
    user = users[0]
    notification = Notification(user_id=user.id, title="A <bill>", message="Due & unpaid", notification_type="bill_due", category="bill", dedupe_key="email-test")
    db.add(notification)
    db.flush()
    db.add(NotificationPreference(user_id=user.id, email_enabled=True))
    db.add(NotificationDelivery(notification_id=notification.id, user_id=user.id, channel="email", destination_key="account"))
    db.commit()

    sent = []
    class FakeSMTP:
        def __init__(self, *args, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def ehlo(self): pass
        def starttls(self, **kwargs): pass
        def login(self, *args): pass
        def send_message(self, message): sent.append(message)
    monkeypatch.setattr(service.settings, "SMTP_HOST", "smtp.example.test")
    monkeypatch.setattr(service.settings, "SMTP_FROM_EMAIL", "billpay@example.test")
    monkeypatch.setattr(service.settings, "SMTP_PORT", 587)
    monkeypatch.setattr(service.smtplib, "SMTP", FakeSMTP)
    service.send_email_notification(user.email, notification)
    assert isinstance(sent[0], EmailMessage)
    assert "Due & unpaid" in sent[0].get_body(preferencelist=("plain",)).get_content()
    assert "&lt;bill&gt;" in sent[0].get_body(preferencelist=("html",)).get_content()

    monkeypatch.setattr(service, "send_email_notification", lambda *args: (_ for _ in ()).throw(RuntimeError("smtp failure")))
    assert service.dispatch_notification_deliveries()["retrying"] == 1
    delivery = db.query(NotificationDelivery).one()
    assert delivery.status == "retry" and delivery.attempts == 1
