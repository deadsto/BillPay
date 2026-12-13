
from sqlalchemy import Column, Integer, String, Numeric, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class SavingsGoal(Base):
    __tablename__ = "savings_goals"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    user = relationship("User", back_populates="savings_goals")

    goal_name = Column(String(100), nullable=False)

    target_amount = Column(Numeric(18, 2), nullable=False)

    saved_amount = Column(Numeric(18, 2), default=0.0)

    target_date = Column(DateTime(timezone=True))

    status = Column(String(30), default="active")

    created_at = Column(DateTime(timezone=True), server_default=func.now())
