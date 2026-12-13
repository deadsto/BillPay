from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class BillCreate(BaseModel):
    bill_name: str = Field(min_length=1, max_length=100)
    bill_type: str = Field(min_length=1, max_length=50)
    provider: str | None = Field(default=None, max_length=100)
    amount: float = Field(gt=0)
    due_date: datetime
    recurrence: Literal["none", "monthly", "quarterly", "yearly"] = "none"
    is_paid: bool = False


class BillUpdate(BaseModel):
    bill_name: str | None = Field(default=None, min_length=1, max_length=100)
    bill_type: str | None = Field(default=None, min_length=1, max_length=50)
    provider: str | None = Field(default=None, max_length=100)
    amount: float | None = Field(default=None, gt=0)
    due_date: datetime | None = None
    recurrence: Literal["none", "monthly", "quarterly", "yearly"] | None = None


class BillRead(ORMModel):
    id: int
    user_id: int
    bill_name: str
    bill_type: str
    provider: str | None
    amount: float
    due_date: datetime
    recurrence: str = "none"
    recurrence_source_id: int | None = None
    is_paid: bool
    created_at: datetime | None = None


class PaymentCreate(BaseModel):
    bill_id: int
    amount: float = Field(gt=0)
    payment_method: str = Field(min_length=1, max_length=50)
    idempotency_key: str = Field(min_length=8, max_length=128)


class PaymentRead(ORMModel):
    id: int
    user_id: int
    bill_id: int
    amount: float
    payment_method: str
    transaction_id: str | None
    provider_reference: str | None = None
    checkout_url: str | None = None
    payment_status: str
    payment_date: datetime | None


class SubscriptionCreate(BaseModel):
    service_name: str = Field(min_length=1, max_length=100)
    category: str | None = Field(default=None, max_length=50)
    amount: float = Field(gt=0)
    billing_cycle: Literal["monthly", "quarterly", "yearly"]
    next_billing_date: datetime
    is_active: bool = True


class SubscriptionUpdate(BaseModel):
    service_name: str | None = Field(default=None, min_length=1, max_length=100)
    category: str | None = Field(default=None, max_length=50)
    amount: float | None = Field(default=None, gt=0)
    billing_cycle: Literal["monthly", "quarterly", "yearly"] | None = None
    next_billing_date: datetime | None = None
    is_active: bool | None = None


class SubscriptionRead(ORMModel):
    id: int
    user_id: int
    service_name: str
    category: str | None
    amount: float
    billing_cycle: str
    next_billing_date: datetime
    is_active: bool
    created_at: datetime | None = None


class GoalCreate(BaseModel):
    goal_name: str = Field(min_length=1, max_length=100)
    target_amount: float = Field(gt=0)
    saved_amount: float = Field(default=0, ge=0)
    target_date: datetime | None = None


class GoalUpdate(BaseModel):
    goal_name: str | None = Field(default=None, min_length=1, max_length=100)
    target_amount: float | None = Field(default=None, gt=0)
    saved_amount: float | None = Field(default=None, ge=0)
    target_date: datetime | None = None
    status: str | None = Field(default=None, max_length=30)


class GoalContribution(BaseModel):
    amount: float = Field(gt=0)


class GoalRead(ORMModel):
    id: int
    user_id: int
    goal_name: str
    target_amount: float
    saved_amount: float
    target_date: datetime | None
    status: str
    created_at: datetime | None = None
