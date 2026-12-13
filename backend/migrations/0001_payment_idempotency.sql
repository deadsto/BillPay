-- Apply once to databases created before payment idempotency was added.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS ix_payments_idempotency_key ON payments (idempotency_key);
