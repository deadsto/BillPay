"""Add idempotency keys to payment records.

Revision ID: 20261212_payment_idempotency
Revises:
"""
from alembic import op

revision = "20261212_payment_idempotency"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128)")
    op.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_payments_idempotency_key ON payments (idempotency_key)")


def downgrade():
    op.execute("DROP INDEX IF EXISTS ix_payments_idempotency_key")
    op.execute("ALTER TABLE payments DROP COLUMN IF EXISTS idempotency_key")
