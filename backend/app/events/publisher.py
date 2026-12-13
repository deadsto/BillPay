import json
import logging
from datetime import datetime, timezone
from uuid import uuid4

import aio_pika

logger = logging.getLogger("billpay.events")
EVENT_EXCHANGE = "billpay.events"


async def publish_event(app, event_type: str, user_id: int, payload: dict,
                        event_id: str | None = None) -> bool:
    connection = getattr(app.state, "rabbitmq", None)
    if connection is None or connection.is_closed:
        logger.warning("event_not_published type=%s reason=broker_unavailable", event_type)
        return False
    event = {"event_id": event_id or str(uuid4()), "event_type": event_type,
             "occurred_at": datetime.now(timezone.utc).isoformat(),
             "user_id": user_id, "payload": payload}
    channel = None
    try:
        channel = await connection.channel(publisher_confirms=True)
        exchange = await channel.declare_exchange(EVENT_EXCHANGE, aio_pika.ExchangeType.DIRECT, durable=True)
        await exchange.publish(aio_pika.Message(
            body=json.dumps(event, separators=(",", ":")).encode("utf-8"),
            content_type="application/json", delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            message_id=event["event_id"], timestamp=datetime.now(timezone.utc)), routing_key="event")
        logger.info("event_published id=%s type=%s", event["event_id"], event_type)
        return True
    except Exception:
        logger.exception("event_publish_failed type=%s", event_type)
        return False
    finally:
        if channel is not None and not channel.is_closed:
            await channel.close()
