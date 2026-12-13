"""Merge notification and password-reset migration branches."""

revision = "20261212_merge_notify"
down_revision = ("20261212_notification_delivery", "20261212_password_reset_tokens")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
