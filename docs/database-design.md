# Database design

PostgreSQL owns relational application data: users, bills, payments, subscriptions, savings goals, and an application outbox. Foreign keys carry user ownership; SQLAlchemy models expose user/finance relationships, and API queries constrain finance rows to the authenticated user. Financial amounts use fixed-precision `NUMERIC(18,2)` after the `20261213_financial_precision` migration. The existing database was checked before migration and had no amount with more than two decimal places.

MongoDB stores `agent_conversations` documents with user ID, prompt, answer, provider, tool names, and timestamp, plus `financial_activity` event documents from RabbitMQ. Redis stores only serialized dashboard aggregates under `billpay:dashboard:{user_id}` for 60 seconds; finance writes invalidate that key and Redis failures fall back to PostgreSQL. `outbox_events` records event envelopes in the same SQL transaction as supported financial writes. A publisher claims and retries outbox records; consumers are idempotent by stable event ID.

Payment idempotency adds a nullable unique `idempotency_key` to `payments`. Apply it using `alembic upgrade head`; the migration is safe for an empty-schema setup after `python create_tables.py` and for existing payment tables.
