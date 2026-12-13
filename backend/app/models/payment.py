
from sqlalchemy import Column, Integer, String, Numeric, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    user = relationship("User", back_populates="payments")

    bill_id = Column(Integer, ForeignKey("bills.id"), nullable=False)

    bill = relationship("Bill", back_populates="payments")

    amount = Column(Numeric(18, 2), nullable=False)

    payment_method = Column(String(50), nullable=False)

    transaction_id = Column(String(100), unique=True)

    idempotency_key = Column(String(128), unique=True, nullable=True, index=True)

    provider_reference = Column(String(120), unique=True, nullable=True, index=True)

    checkout_url = Column(String(1000), nullable=True)

    payment_status = Column(String(30), default="pending")

    payment_date = Column(DateTime(timezone=True), server_default=func.now())
