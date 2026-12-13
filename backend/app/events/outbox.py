import asyncio
import logging
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy import or_

from app.database import SessionLocal
from app.events.publisher import publish_event
from app.models import OutboxEvent

logger = logging.getLogger("billpay.outbox")
_MAX_BATCH = 25
_CLAIM_TIMEOUT = timedelta(minutes=2)


def enqueue_event(db, event_type: str, user_id: int, payload: dict) -> OutboxEvent:
    event = OutboxEvent(event_id=str(uuid4()), event_type=event_type,
                         user_id=user_id, payload=payload)
    db.add(event)
    return event


def _claim_batch() -> list[dict]:
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        rows = (db.query(OutboxEvent).filter(
            or_(
                (OutboxEvent.status == "pending") & (OutboxEvent.available_at <= now),
                (OutboxEvent.status == "processing") & (OutboxEvent.claimed_at <= now - _CLAIM_TIMEOUT),
            )
        ).order_by(OutboxEvent.id).with_for_update(skip_locked=True).limit(_MAX_BATCH).all())
        claimed = []
        for row in rows:
            row.status = "processing"
            row.claimed_at = now
            row.attempts += 1
            claimed.append({"id": row.id, "event_id": row.event_id, "event_type": row.event_type,
                            "user_id": row.user_id, "payload": row.payload})
        db.commit()
        return claimed
    except Exception:
        db.rollback()
        logger.exception("outbox_claim_failed")
        return []
    finally:
        db.close()


def _finish(event_id: int, published: bool, error: str | None = None) -> None:
    db = SessionLocal()
    try:
        row = db.query(OutboxEvent).filter(OutboxEvent.id == event_id,
                                           OutboxEvent.status == "processing").first()
        if row is None:
            return
        now = datetime.now(timezone.utc)
        if published:
            row.status = "published"
            row.published_at = now
            row.last_error = None
        else:
            row.status = "pending"
            row.available_at = now + timedelta(seconds=min(3600, 2 ** min(row.attempts, 10)))
            row.last_error = error[:80] if error else "broker unavailable"
        row.claimed_at = None
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("outbox_finish_failed event_id=%s", event_id)
    finally:
        db.close()


async def dispatch_outbox_events(app) -> int:
    connection = getattr(app.state, "rabbitmq", None)
    if connection is None or connection.is_closed:
        return 0
    events = await asyncio.to_thread(_claim_batch)
    published_count = 0
    for event in events:
        try:
            published = await publish_event(
                app, event["event_type"], event["user_id"], event["payload"],
                event_id=event["event_id"],
            )
            await asyncio.to_thread(_finish, event["id"], published,
                                    None if published else "broker unavailable")
            published_count += int(published)
        except Exception as exc:
            logger.exception("outbox_publish_failed event_id=%s", event["event_id"])
            await asyncio.to_thread(_finish, event["id"], False, type(exc).__name__)
    return published_count
