"""Use fixed-precision amounts and store hosted payment-link references."""
from alembic import op
import sqlalchemy as sa


revision = "20261213_financial_precision"
down_revision = "20261212_merge_notify"
branch_labels = None
depends_on = None


def upgrade():
    # Existing production/demo amounts were checked to have at most two decimal
    # places before this migration. ROUND is retained for safe currency scale.
    for table, column in (
        ("bills", "amount"),
        ("payments", "amount"),
        ("subscriptions", "amount"),
        ("savings_goals", "target_amount"),
        ("savings_goals", "saved_amount"),
    ):
        op.alter_column(
            table,
            column,
            type_=sa.Numeric(18, 2),
            existing_type=sa.Float(),
            postgresql_using=f"ROUND({column}::numeric, 2)",
        )
    op.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS provider_reference VARCHAR(120)")
    op.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS checkout_url VARCHAR(1000)")
    op.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_payments_provider_reference ON payments (provider_reference)")
    op.execute("""
        CREATE TABLE IF NOT EXISTS outbox_events (
            id SERIAL PRIMARY KEY,
            event_id VARCHAR(36) NOT NULL,
            event_type VARCHAR(64) NOT NULL,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            payload JSON NOT NULL,
            status VARCHAR(16) NOT NULL DEFAULT 'pending',
            attempts INTEGER NOT NULL DEFAULT 0,
            available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            claimed_at TIMESTAMPTZ,
            published_at TIMESTAMPTZ,
            last_error VARCHAR(80),
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
    """)
    op.execute("CREATE INDEX IF NOT EXISTS ix_outbox_pending ON outbox_events (status, available_at)")
    op.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_outbox_events_event_id ON outbox_events (event_id)")


def downgrade():
    op.execute("DROP INDEX IF EXISTS ix_outbox_events_event_id")
    op.execute("DROP INDEX IF EXISTS ix_outbox_pending")
    op.execute("DROP TABLE IF EXISTS outbox_events")
    op.execute("DROP INDEX IF EXISTS ix_payments_provider_reference")
    op.execute("ALTER TABLE payments DROP COLUMN IF EXISTS checkout_url")
    op.execute("ALTER TABLE payments DROP COLUMN IF EXISTS provider_reference")
    for table, column in (
        ("savings_goals", "saved_amount"),
        ("savings_goals", "target_amount"),
        ("subscriptions", "amount"),
        ("payments", "amount"),
        ("bills", "amount"),
    ):
        op.alter_column(
            table,
            column,
            type_=sa.Float(),
            existing_type=sa.Numeric(18, 2),
            postgresql_using=f"{column}::double precision",
        )
