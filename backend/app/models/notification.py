from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.sql import func

from app.database import Base


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        UniqueConstraint("user_id", "dedupe_key", name="uq_notifications_user_dedupe"),
        Index("ix_notifications_user_created", "user_id", "created_at"),
        Index("ix_notifications_user_read_created", "user_id", "is_read", "created_at"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50), nullable=False)
    category = Column(String(30), nullable=False)
    related_entity_id = Column(Integer)
    is_read = Column(Boolean, nullable=False, default=False, server_default="false")
    dedupe_key = Column(String(180), nullable=False)
    scheduled_at = Column(DateTime(timezone=True))
    sent_at = Column(DateTime(timezone=True), server_default=func.now())
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    bill_reminders = Column(Boolean, nullable=False, default=True, server_default="true")
    subscription_alerts = Column(Boolean, nullable=False, default=True, server_default="true")
    payment_updates = Column(Boolean, nullable=False, default=True, server_default="true")
    savings_milestones = Column(Boolean, nullable=False, default=True, server_default="true")
    email_enabled = Column(Boolean, nullable=False, default=False, server_default="false")
    push_enabled = Column(Boolean, nullable=False, default=False, server_default="false")
    timezone = Column(String(64), nullable=False, default="UTC", server_default="UTC")
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class PushDevice(Base):
    __tablename__ = "push_devices"
    __table_args__ = (UniqueConstraint("token_hash", name="uq_push_devices_token_hash"), Index("ix_push_devices_user", "user_id"))

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash = Column(String(64), nullable=False)
    token_ciphertext = Column(Text, nullable=False)
    platform = Column(String(16), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class NotificationDelivery(Base):
    __tablename__ = "notification_deliveries"
    __table_args__ = (
        UniqueConstraint("notification_id", "channel", "destination_key", name="uq_notification_delivery_destination"),
        Index("ix_notification_delivery_pending", "status", "next_attempt_at"),
    )

    id = Column(Integer, primary_key=True)
    notification_id = Column(Integer, ForeignKey("notifications.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    channel = Column(String(16), nullable=False)
    destination_key = Column(String(80), nullable=False)
    status = Column(String(20), nullable=False, default="pending", server_default="pending")
    attempts = Column(Integer, nullable=False, default=0, server_default="0")
    next_attempt_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_error = Column(String(240))
    sent_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
