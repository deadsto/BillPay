
from sqlalchemy import Column, Integer, String, Numeric, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Bill(Base):
    __tablename__ = "bills"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    user = relationship("User", back_populates="bills")

    bill_name = Column(String(100), nullable=False)

    bill_type = Column(String(50), nullable=False)

    provider = Column(String(100))

    amount = Column(Numeric(18, 2), nullable=False)

    due_date = Column(DateTime(timezone=True), nullable=False)

    recurrence = Column(String(16), nullable=False, default="none", server_default="none")

    recurrence_source_id = Column(Integer, ForeignKey("bills.id", ondelete="SET NULL"), unique=True)

    is_paid = Column(Boolean, default=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    payments = relationship("Payment", back_populates="bill")
