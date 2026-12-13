# Events and change data capture

Finance routes write supported events into the PostgreSQL `outbox_events` table in the same transaction as the bill, payment, subscription, or savings-goal mutation. A dispatcher claims rows with `FOR UPDATE SKIP LOCKED`, publishes stable event IDs with RabbitMQ publisher confirms, and retries rows with bounded backoff. A crash after broker confirmation but before marking the row published can redeliver; the consumer is idempotent by event ID. RabbitMQ uses a durable direct exchange and event/retry/dead-letter queues; failed consumer messages use the five-second retry queue for up to three retries (four deliveries total). `/health` reports broker connectivity.

The implemented change mechanism is application-level event publishing, not database-log-based CDC. A process failure between SQL commit and broker publish can lose an event. A production extension should use a transactional outbox table written in the same PostgreSQL transaction, then publish versioned events; the current consumer is idempotent, retries transient failures, and routes exhausted messages to a DLQ.

```mermaid
flowchart LR
  API[FastAPI write] --> PG[(PostgreSQL transaction + outbox row)]
  API --> Cache[Invalidate Redis key]
  PG --> Publisher[Outbox dispatcher]
  Publisher -. publisher confirms .-> MQ[(RabbitMQ durable exchange)]
  MQ --> Consumer[Activity consumer]
  Consumer --> Mongo[(MongoDB activity history)]
  Consumer -. retry limit .-> DLQ[(Dead-letter queue)]
```
