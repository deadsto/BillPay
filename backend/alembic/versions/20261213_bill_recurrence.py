"""Add recurring bill cadence and occurrence linkage."""

from alembic import op
import sqlalchemy as sa


revision = "20261213_bill_recurrence"
down_revision = "20261213_financial_precision"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "bills",
        sa.Column("recurrence", sa.String(length=16), nullable=False, server_default="none"),
    )
    op.add_column(
        "bills",
        sa.Column("recurrence_source_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_bills_recurrence_source_id_bills",
        "bills",
        "bills",
        ["recurrence_source_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_unique_constraint(
        "uq_bills_recurrence_source_id", "bills", ["recurrence_source_id"]
    )


def downgrade():
    op.drop_constraint("uq_bills_recurrence_source_id", "bills", type_="unique")
    op.drop_constraint("fk_bills_recurrence_source_id_bills", "bills", type_="foreignkey")
    op.drop_column("bills", "recurrence_source_id")
    op.drop_column("bills", "recurrence")
