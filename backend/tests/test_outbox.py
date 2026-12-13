import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base
from app.events import outbox
from app.models import OutboxEvent, User


def make_database(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    monkeypatch.setattr(outbox, "SessionLocal", factory)
    db = factory()
    user = User(full_name="Outbox Test", email="outbox@example.test", hashed_password="test-only")
    db.add(user)
    db.commit()
    return engine, factory, db, user


def test_outbox_publishes_with_stable_event_id_and_is_idempotent(monkeypatch):
    engine, factory, db, user = make_database(monkeypatch)
    try:
        event = outbox.enqueue_event(db, "bill_created", user.id, {"bill_id": 7})
        event_id = event.event_id
        db.commit()
        published = []

        async def send(app, event_type, user_id, payload, event_id=None):
            published.append((event_id, event_type, user_id, payload))
            return True

        monkeypatch.setattr(outbox, "publish_event", send)
        app = SimpleNamespace(state=SimpleNamespace(rabbitmq=SimpleNamespace(is_closed=False)))
        assert asyncio.run(outbox.dispatch_outbox_events(app)) == 1
        assert asyncio.run(outbox.dispatch_outbox_events(app)) == 0
        stored = db.query(OutboxEvent).one()
        assert stored.status == "published"
        assert stored.event_id == event_id
        assert published == [(event_id, "bill_created", user.id, {"bill_id": 7})]
    finally:
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_outbox_retries_when_broker_does_not_confirm(monkeypatch):
    engine, factory, db, user = make_database(monkeypatch)
    try:
        outbox.enqueue_event(db, "bill_created", user.id, {"bill_id": 8})
        db.commit()

        async def fail_to_send(*args, **kwargs):
            return False

        monkeypatch.setattr(outbox, "publish_event", fail_to_send)
        app = SimpleNamespace(state=SimpleNamespace(rabbitmq=SimpleNamespace(is_closed=False)))
        assert asyncio.run(outbox.dispatch_outbox_events(app)) == 0
        stored = db.query(OutboxEvent).one()
        assert stored.status == "pending"
        assert stored.attempts == 1
        assert stored.last_error == "broker unavailable"
        assert stored.available_at.replace(tzinfo=timezone.utc) > datetime.now(timezone.utc)
    finally:
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()
