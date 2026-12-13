import json
import logging
import asyncio

import aio_pika

from app.database import mongo_database
from app.events.publisher import EVENT_EXCHANGE
from app.services.notifications import process_financial_event

logger = logging.getLogger("billpay.events")
RETRY_EXCHANGE = "billpay.events.retry"
DEAD_EXCHANGE = "billpay.events.dead"


async def consume_events(connection) -> None:
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=20)
    events_exchange = await channel.declare_exchange(EVENT_EXCHANGE, aio_pika.ExchangeType.DIRECT, durable=True)
    retry_exchange = await channel.declare_exchange(RETRY_EXCHANGE, aio_pika.ExchangeType.DIRECT, durable=True)
    dead_exchange = await channel.declare_exchange(DEAD_EXCHANGE, aio_pika.ExchangeType.DIRECT, durable=True)
    queue = await channel.declare_queue("billpay.events", durable=True,
        arguments={"x-dead-letter-exchange": DEAD_EXCHANGE, "x-dead-letter-routing-key": "dead"})
    await queue.bind(events_exchange, routing_key="event")
    retry_queue = await channel.declare_queue("billpay.events.retry", durable=True,
        arguments={"x-message-ttl": 5000, "x-dead-letter-exchange": EVENT_EXCHANGE,
                   "x-dead-letter-routing-key": "event"})
    await retry_queue.bind(retry_exchange, routing_key="retry")
    dead_queue = await channel.declare_queue("billpay.events.dead", durable=True)
    await dead_queue.bind(dead_exchange, routing_key="dead")
    await asyncio.to_thread(mongo_database.financial_activity.create_index, "event_id", unique=True)
    logger.info("event_consumer_started queue=%s", queue.name)

    async with queue.iterator() as messages:
        async for message in messages:
            try:
                event = json.loads(message.body)
                if not all(k in event for k in ("event_id", "event_type", "occurred_at", "user_id", "payload")):
                    raise ValueError("Malformed event envelope")
                await asyncio.to_thread(process_financial_event, event)
                await asyncio.to_thread(
                    mongo_database.financial_activity.update_one,
                    {"event_id": event["event_id"]}, {"$setOnInsert": event}, upsert=True)
                logger.info("event_processed id=%s type=%s", event["event_id"], event["event_type"])
                await message.ack()
            except Exception:
                retries = int((message.headers or {}).get("billpay-retries", 0))
                if retries < 3:
                    headers = dict(message.headers or {})
                    headers["billpay-retries"] = retries + 1
                    await retry_exchange.publish(aio_pika.Message(
                        body=message.body, headers=headers, content_type=message.content_type,
                        delivery_mode=aio_pika.DeliveryMode.PERSISTENT), routing_key="retry")
                    await message.ack()
                    logger.exception("event_retry_scheduled attempt=%s", retries + 1)
                else:
                    logger.exception("event_dead_lettered attempts=%s", retries)
                    await message.reject(requeue=False)
