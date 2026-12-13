from datetime import datetime, timedelta, timezone
from calendar import monthrange
from decimal import Decimal
import hashlib
import logging
import json
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.auth.dependencies import get_db
from app.config import settings
from app.database import redis_client
from app.events.outbox import dispatch_outbox_events, enqueue_event
from app.services.razorpay import PaymentProviderError, create_payment_link, verify_webhook_signature
from app.models import Bill, Payment, SavingsGoal, Subscription, User
from app.services.notifications import add_notification, add_subscription_spend_summary, schedule_bill_reminder, dispatch_notification_deliveries
from app.schemas.finance import (
    BillCreate, BillRead, BillUpdate, GoalCreate, GoalRead, GoalUpdate,
    GoalContribution, PaymentCreate, PaymentRead, SubscriptionCreate, SubscriptionRead,
    SubscriptionUpdate,
)

router = APIRouter(tags=["Financial management"])
logger = logging.getLogger("billpay.cache")


def bust_cache(user_id: int) -> None:
    try:
        redis_client.delete(f"billpay:dashboard:{user_id}")
    except Exception as exc:
        logger.debug("Dashboard cache invalidation failed: %s", exc)


def persist_notification(db: Session, **values) -> None:
    try:
        add_notification(db, **values)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Notification record could not be persisted")


def persist_subscription_spend_summary(db: Session, user_id: int, subscription_id: int, transition_id: str) -> None:
    try:
        add_subscription_spend_summary(db, user_id, subscription_id, transition_id)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Subscription spending notification could not be persisted")


def persist_bill_due_reminder(db: Session, bill: Bill) -> bool:
    """Persist due-soon reminders without allowing email issues to block bill saves."""
    try:
        created = schedule_bill_reminder(db, bill)
        db.commit()
        return created
    except Exception:
        db.rollback()
        logger.exception("Bill due reminder could not be persisted bill_id=%s", bill.id)
        return False


def owned_or_404(db: Session, model, record_id: int, user_id: int):
    record = db.query(model).filter(model.id == record_id, model.user_id == user_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Record not found")
    return record


def create_next_bill_occurrence(db: Session, bill: Bill) -> Bill | None:
    """Create one pending next-cycle bill after a recurring bill is paid."""
    months_to_add = {"monthly": 1, "quarterly": 3, "yearly": 12}.get(bill.recurrence)
    if not months_to_add:
        return None
    existing = db.query(Bill).filter(Bill.recurrence_source_id == bill.id).first()
    if existing:
        return existing

    due = bill.due_date
    anchor = bill
    while anchor.recurrence_source_id is not None:
        parent = db.query(Bill).filter(
            Bill.id == anchor.recurrence_source_id,
            Bill.user_id == bill.user_id,
        ).first()
        if parent is None:
            break
        anchor = parent
    anchor_day = anchor.due_date.day
    month_index = due.month - 1 + months_to_add
    year = due.year + month_index // 12
    month = month_index % 12 + 1
    day = min(anchor_day, monthrange(year, month)[1])
    next_due_date = due.replace(year=year, month=month, day=day)
    upcoming = Bill(
        user_id=bill.user_id,
        bill_name=bill.bill_name,
        bill_type=bill.bill_type,
        provider=bill.provider,
        amount=bill.amount,
        due_date=next_due_date,
        recurrence=bill.recurrence,
        recurrence_source_id=bill.id,
        is_paid=False,
    )
    db.add(upcoming)
    db.flush()
    return upcoming


def complete_mock_payment(db: Session, payment: Payment, bill: Bill) -> None:
    """Confirm a local demo payment and prepare its next recurring bill."""
    if payment.payment_status != "pending" or bill.is_paid:
        return
    payment.payment_status = "successful"
    payment.transaction_id = f"SIM-{uuid4().hex}"
    bill.is_paid = True
    create_next_bill_occurrence(db, bill)
    enqueue_event(db, "payment_completed", payment.user_id,
                  {"payment_id": payment.id, "bill_id": bill.id,
                   "amount": float(payment.amount), "simulated": True})
    db.commit()
    db.refresh(payment)
    bust_cache(payment.user_id)
    persist_notification(db, user_id=payment.user_id, title="Payment successful",
                         message=f"₹{payment.amount:,.2f} simulated demo payment for {bill.bill_name}. Reference: {payment.transaction_id}.",
                         notification_type="payment_successful", category="payment",
                         related_entity_id=payment.id, dedupe_key=f"payment:{payment.id}:successful")


@router.post("/bills/", response_model=BillRead, status_code=201)
def create_bill(payload: BillCreate, background_tasks: BackgroundTasks, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = Bill(user_id=user.id, **payload.model_dump())
    db.add(item); db.flush()
    enqueue_event(db, "bill_created", user.id, {"bill_id": item.id, "amount": float(item.amount)})
    db.commit(); db.refresh(item); bust_cache(user.id)
    if persist_bill_due_reminder(db, item):
        background_tasks.add_task(dispatch_notification_deliveries)
    background_tasks.add_task(dispatch_outbox_events, request.app)
    return item


@router.get("/bills/", response_model=list[BillRead])
def list_bills(payment_status: str | None = Query(default=None, pattern="^(paid|unpaid|overdue|upcoming)$"), category: str | None = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = db.query(Bill).filter(Bill.user_id == user.id)
    now = datetime.now(timezone.utc)
    if category:
        query = query.filter(Bill.bill_type.ilike(category))
    if payment_status == "paid": query = query.filter(Bill.is_paid.is_(True))
    elif payment_status == "unpaid": query = query.filter(Bill.is_paid.is_(False))
    elif payment_status == "overdue": query = query.filter(Bill.is_paid.is_(False), Bill.due_date < now)
    elif payment_status == "upcoming": query = query.filter(Bill.is_paid.is_(False), Bill.due_date >= now, Bill.due_date <= now + timedelta(days=30))
    return query.order_by(Bill.due_date).all()


@router.get("/bills/{bill_id}", response_model=BillRead)
def get_bill(bill_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return owned_or_404(db, Bill, bill_id, user.id)


@router.put("/bills/{bill_id}", response_model=BillRead)
def update_bill(bill_id: int, payload: BillUpdate, background_tasks: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, Bill, bill_id, user.id)
    changes = payload.model_dump(exclude_unset=True)
    if any(changes.get(key, object()) is None for key in ("bill_name", "bill_type", "amount", "due_date", "recurrence")):
        raise HTTPException(status_code=422, detail="Required bill fields cannot be null")
    for key, value in changes.items(): setattr(item, key, value)
    if item.is_paid:
        create_next_bill_occurrence(db, item)
    db.commit(); db.refresh(item); bust_cache(user.id)
    if persist_bill_due_reminder(db, item):
        background_tasks.add_task(dispatch_notification_deliveries)
    return item


@router.delete("/bills/{bill_id}", status_code=204)
def delete_bill(bill_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, Bill, bill_id, user.id)
    if db.query(Payment.id).filter(Payment.bill_id == item.id, Payment.user_id == user.id).first():
        raise HTTPException(status_code=409, detail="A bill with payment history cannot be deleted")
    db.delete(item); db.commit(); bust_cache(user.id)


@router.post("/payments/", response_model=PaymentRead, status_code=201)
def create_payment(payload: PaymentCreate, background_tasks: BackgroundTasks, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    existing = db.query(Payment).filter(Payment.idempotency_key == payload.idempotency_key, Payment.user_id == user.id).with_for_update().first()
    if existing:
        if settings.PAYMENT_PROVIDER.lower() == "mock" and existing.payment_status == "pending":
            bill = owned_or_404(db, Bill, existing.bill_id, user.id)
            if not bill.is_paid:
                complete_mock_payment(db, existing, bill)
                background_tasks.add_task(dispatch_outbox_events, request.app)
                return existing
        if settings.PAYMENT_PROVIDER.lower() == "razorpay" and not existing.checkout_url:
            bill = owned_or_404(db, Bill, existing.bill_id, user.id)
            _ensure_razorpay_checkout(existing, bill, db)
        return existing
    bill = owned_or_404(db, Bill, payload.bill_id, user.id)
    if bill.is_paid:
        raise HTTPException(status_code=409, detail="Bill is already paid")
    if payload.amount != bill.amount:
        raise HTTPException(status_code=422, detail="Payment amount must match the bill amount")
    # The mock provider is explicit and labels transactions as simulated. Otherwise
    # the record remains pending until a verified provider callback is integrated.
    provider = settings.PAYMENT_PROVIDER.lower()
    if provider == "razorpay" and (not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET):
        raise HTTPException(status_code=503, detail="Razorpay payment checkout is not configured")
    if provider not in {"manual", "mock", "razorpay"}:
        raise HTTPException(status_code=503, detail="Configured payment provider is not supported")
    if provider == "mock":
        prior_pending = db.query(Payment).filter(
            Payment.user_id == user.id,
            Payment.bill_id == bill.id,
            Payment.payment_status == "pending",
        ).order_by(Payment.id.desc()).with_for_update().first()
        if prior_pending:
            complete_mock_payment(db, prior_pending, bill)
            background_tasks.add_task(dispatch_outbox_events, request.app)
            return prior_pending
    mocked = provider == "mock"
    payment = Payment(user_id=user.id, bill_id=bill.id, amount=payload.amount,
                      payment_method="razorpay" if provider == "razorpay" else payload.payment_method,
                      idempotency_key=payload.idempotency_key,
                      transaction_id=f"SIM-{uuid4().hex}" if mocked else f"PENDING-{uuid4().hex}",
                      payment_status="successful" if mocked else "pending")
    db.add(payment)
    try:
        db.flush()
        if mocked:
            bill.is_paid = True
            create_next_bill_occurrence(db, bill)
        event_type = "payment_completed" if mocked else "payment_created"
        enqueue_event(db, event_type, user.id,
                      {"payment_id": payment.id, "bill_id": bill.id,
                       "amount": float(payment.amount), "simulated": mocked})
        db.commit()
    except Exception:
        db.rollback()
        existing = db.query(Payment).filter(Payment.idempotency_key == payload.idempotency_key, Payment.user_id == user.id).first()
        if existing: return existing
        if db.query(Payment.id).filter(Payment.idempotency_key == payload.idempotency_key).first():
            raise HTTPException(status_code=409, detail="Idempotency key has already been used")
        raise
    db.refresh(payment); bust_cache(user.id)
    payment_label = "simulated demo payment" if payment.payment_status == "successful" and str(payment.transaction_id or "").startswith("SIM-") else "payment"
    persist_notification(db, user_id=user.id, title=f"Payment {payment.payment_status}",
                     message=f"₹{payment.amount:,.2f} {payment_label} for {bill.bill_name}. Reference: {payment.transaction_id or 'not available'}.",
                     notification_type=f"payment_{payment.payment_status}", category="payment", related_entity_id=payment.id,
                     dedupe_key=f"payment:{payment.id}:{payment.payment_status}")
    if provider == "razorpay":
        _ensure_razorpay_checkout(payment, bill, db)
    background_tasks.add_task(dispatch_outbox_events, request.app)
    return payment


def _ensure_razorpay_checkout(payment: Payment, bill: Bill, db: Session) -> None:
    if payment.checkout_url:
        return
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=503, detail="Razorpay payment checkout is not configured")
    reference = "bp-" + hashlib.sha256(str(payment.idempotency_key).encode("utf-8")).hexdigest()[:32]
    try:
        link = create_payment_link(amount=payment.amount, reference_id=reference,
                                   description=f"BillPay: {bill.bill_name}")
    except PaymentProviderError as exc:
        raise HTTPException(status_code=502, detail="Could not start the payment checkout. Please retry.") from exc
    payment.provider_reference = link["id"]
    payment.checkout_url = link["short_url"]
    db.commit()
    db.refresh(payment)


@router.post("/payments/webhooks/razorpay")
async def razorpay_payment_webhook(request: Request, background_tasks: BackgroundTasks,
                                  db: Session = Depends(get_db)):
    body = await request.body()
    if not verify_webhook_signature(body, request.headers.get("X-Razorpay-Signature")):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")
    try:
        event = json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Invalid webhook payload") from exc
    event_type = event.get("event")
    if event_type not in {"payment_link.paid", "payment_link.expired"}:
        return {"received": True, "processed": False}
    link = ((event.get("payload") or {}).get("payment_link") or {}).get("entity") or {}
    provider_id = link.get("id")
    if not provider_id:
        raise HTTPException(status_code=400, detail="Payment link reference is missing")
    payment = db.query(Payment).filter(Payment.provider_reference == provider_id).with_for_update().first()
    if payment is None:
        raise HTTPException(status_code=503, detail="Payment link is not available yet")
    if event_type == "payment_link.paid" and payment.payment_status != "successful":
        expected_paise = int((payment.amount * Decimal(100)).quantize(Decimal("1")))
        if (link.get("currency", "").upper() != settings.PAYMENT_CURRENCY.upper()
                or int(link.get("amount_paid", -1)) != expected_paise):
            raise HTTPException(status_code=400, detail="Payment amount or currency does not match")
        bill = db.query(Bill).filter(Bill.id == payment.bill_id,
                                     Bill.user_id == payment.user_id).with_for_update().first()
        if bill is None:
            raise HTTPException(status_code=409, detail="Payment bill could not be verified")
        payment.payment_status = "successful"
        payment.transaction_id = (((event.get("payload") or {}).get("payment") or {}).get("entity") or {}).get("id") or f"RAZORPAY-{provider_id}"
        bill.is_paid = True
        create_next_bill_occurrence(db, bill)
        enqueue_event(db, "payment_status_changed", payment.user_id,
                      {"payment_id": payment.id, "status": "successful", "provider": "razorpay"})
        persist_notification(db, user_id=payment.user_id, title="Payment successful",
                             message=f"â‚¹{payment.amount:,.2f} payment confirmed for {bill.bill_name}.",
                             notification_type="payment_successful", category="payment",
                             related_entity_id=payment.id, dedupe_key=f"payment:{payment.id}:successful")
        bust_cache(payment.user_id)
    elif event_type == "payment_link.expired" and payment.payment_status == "pending":
        payment.payment_status = "failed"
        enqueue_event(db, "payment_status_changed", payment.user_id,
                      {"payment_id": payment.id, "status": "failed", "provider": "razorpay"})
        persist_notification(db, user_id=payment.user_id, title="Payment link expired",
                             message=f"The payment link for {payment.transaction_id} expired before payment.",
                             notification_type="payment_failed", category="payment",
                             related_entity_id=payment.id, dedupe_key=f"payment:{payment.id}:failed")
        bust_cache(payment.user_id)
    db.commit()
    background_tasks.add_task(dispatch_outbox_events, request.app)
    return {"received": True, "processed": True}


@router.get("/payments/", response_model=list[PaymentRead])
def list_payments(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(Payment).filter(Payment.user_id == user.id).order_by(Payment.payment_date.desc()).all()


@router.get("/payments/history", response_model=list[PaymentRead])
def payment_history(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return list_payments(db, user)


@router.get("/payments/summary")
def payment_summary(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.query(Payment).filter(Payment.user_id == user.id).all()
    return {"count": len(rows), "successful_amount": float(sum((p.amount for p in rows if p.payment_status == "successful"), Decimal("0.00"))),
            "pending_count": sum(p.payment_status == "pending" for p in rows),
            "failed_count": sum(p.payment_status == "failed" for p in rows)}


@router.get("/payments/{payment_id}", response_model=PaymentRead)
def get_payment(payment_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return owned_or_404(db, Payment, payment_id, user.id)


@router.post("/subscriptions/", response_model=SubscriptionRead, status_code=201)
def create_subscription(payload: SubscriptionCreate, background_tasks: BackgroundTasks, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = Subscription(user_id=user.id, **payload.model_dump()); db.add(item); db.flush()
    enqueue_event(db, "subscription_created", user.id,
                  {"subscription_id": item.id, "service_name": item.service_name, "amount": float(item.amount)})
    db.commit(); db.refresh(item); bust_cache(user.id)
    if item.is_active:
        persist_subscription_spend_summary(db, user.id, item.id, "created")
    duplicates = db.query(Subscription.id).filter(Subscription.user_id == user.id,
        Subscription.is_active.is_(True), Subscription.service_name.ilike(item.service_name)).count()
    if duplicates > 1:
        persist_notification(db, user_id=user.id, title="Possible duplicate subscription",
                         message=f"You have more than one active {item.service_name} subscription. Review your subscriptions.",
                         notification_type="subscription_duplicate", category="subscription", related_entity_id=item.id,
                         dedupe_key=f"subscription-duplicate:{item.service_name.strip().casefold()}")
    background_tasks.add_task(dispatch_outbox_events, request.app)
    return item


@router.get("/subscriptions/")
def list_subscriptions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    items = db.query(Subscription).filter(Subscription.user_id == user.id).order_by(Subscription.next_billing_date).all()
    monthly = sum((x.amount / {"monthly": Decimal(1), "quarterly": Decimal(3), "yearly": Decimal(12)}[x.billing_cycle] for x in items if x.is_active), Decimal("0.00"))
    names = {}
    for x in items:
        names.setdefault(x.service_name.strip().casefold(), []).append(x.id)
    return {"items": [SubscriptionRead.model_validate(x).model_dump(mode="json") for x in items],
            "monthly_total": float(round(monthly, 2)), "yearly_total": float(round(monthly * 12, 2)),
            "review_ids": [i for ids in names.values() if len(ids) > 1 for i in ids]}


@router.get("/subscriptions/{subscription_id}", response_model=SubscriptionRead)
def get_subscription(subscription_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return owned_or_404(db, Subscription, subscription_id, user.id)


@router.put("/subscriptions/{subscription_id}", response_model=SubscriptionRead)
def update_subscription(subscription_id: int, payload: SubscriptionUpdate, background_tasks: BackgroundTasks, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, Subscription, subscription_id, user.id)
    was_active = item.is_active
    old_amount, old_cycle = item.amount, item.billing_cycle
    changes = payload.model_dump(exclude_unset=True)
    if any(changes.get(key, object()) is None for key in ("service_name", "amount", "billing_cycle", "next_billing_date", "is_active")):
        raise HTTPException(status_code=422, detail="Required subscription fields cannot be null")
    for k, v in changes.items(): setattr(item, k, v)
    status_changed = item.is_active != was_active
    spending_changed = status_changed or item.amount != old_amount or item.billing_cycle != old_cycle
    if spending_changed:
        transition_id = uuid4().hex
        enqueue_event(db, "subscription_updated", user.id,
                      {"subscription_id": item.id, "service_name": item.service_name,
                       "is_active": item.is_active, "transition_id": transition_id,
                       "status_changed": status_changed, "spending_changed": spending_changed})
    db.commit(); db.refresh(item); bust_cache(user.id)
    if spending_changed:
        if status_changed:
            state = "active" if item.is_active else "inactive"
            persist_notification(db, user_id=user.id, title=f"{item.service_name} marked {state}",
                                 message=f"Your {item.service_name} subscription is now {state}.",
                                 notification_type="subscription_status", category="subscription", related_entity_id=item.id,
                                 dedupe_key=f"subscription:{item.id}:status:{transition_id}")
        persist_subscription_spend_summary(db, user.id, item.id, transition_id)
        background_tasks.add_task(dispatch_outbox_events, request.app)
    return item


@router.delete("/subscriptions/{subscription_id}", status_code=204)
def delete_subscription(subscription_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, Subscription, subscription_id, user.id); db.delete(item); db.commit(); bust_cache(user.id)


@router.post("/savings-goals/", response_model=GoalRead, status_code=201)
def create_goal(payload: GoalCreate, background_tasks: BackgroundTasks, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = SavingsGoal(user_id=user.id, **payload.model_dump()); db.add(item); db.flush()
    enqueue_event(db, "savings_goal_created", user.id,
                  {"goal_id": item.id, "target_amount": float(item.target_amount)})
    db.commit(); db.refresh(item); bust_cache(user.id)
    background_tasks.add_task(dispatch_outbox_events, request.app)
    return item


@router.get("/savings-goals/", response_model=list[GoalRead])
def list_goals(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(SavingsGoal).filter(SavingsGoal.user_id == user.id).order_by(SavingsGoal.target_date).all()


@router.get("/savings-goals/{goal_id}")
def get_goal(goal_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, SavingsGoal, goal_id, user.id)
    remain = max(item.target_amount - item.saved_amount, Decimal(0))
    months = max((item.target_date.date() - datetime.now(timezone.utc).date()).days / 30, 1) if item.target_date else None
    return {**GoalRead.model_validate(item).model_dump(mode="json"), "remaining_amount": remain,
            "completion_percent": round(min(item.saved_amount / item.target_amount * 100, 100), 1),
            "required_monthly_savings": float(round(remain / Decimal(str(months)), 2)) if months else None}


@router.post("/savings-goals/{goal_id}/contributions", response_model=GoalRead)
def contribute_to_goal(goal_id: int, payload: GoalContribution, background_tasks: BackgroundTasks, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, SavingsGoal, goal_id, user.id)
    item.saved_amount = min(item.saved_amount + Decimal(str(payload.amount)), item.target_amount)
    if item.saved_amount >= item.target_amount: item.status = "completed"
    db.flush()
    enqueue_event(db, "savings_goal_progressed", user.id,
                  {"goal_id": item.id, "saved_amount": float(item.saved_amount)})
    db.commit(); db.refresh(item); bust_cache(user.id)
    percent = min(int(item.saved_amount / item.target_amount * 100), 100) if item.target_amount else 0
    for milestone in (25, 50, 75, 100):
        if percent >= milestone:
            persist_notification(db, user_id=user.id, title=f"{milestone}% of your goal reached",
                             message=f"Great progress! You have completed {milestone}% of your {item.goal_name} savings goal.",
                             notification_type="savings_milestone", category="savings", related_entity_id=item.id,
                             dedupe_key=f"goal:{item.id}:milestone:{milestone}")
    background_tasks.add_task(dispatch_outbox_events, request.app)
    return item


@router.put("/savings-goals/{goal_id}", response_model=GoalRead)
def update_goal(goal_id: int, payload: GoalUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, SavingsGoal, goal_id, user.id)
    changes = payload.model_dump(exclude_unset=True)
    if any(changes.get(key, object()) is None for key in ("goal_name", "target_amount", "saved_amount")):
        raise HTTPException(status_code=422, detail="Required savings goal fields cannot be null")
    for k, v in changes.items(): setattr(item, k, v)
    db.commit(); db.refresh(item); bust_cache(user.id); return item


@router.delete("/savings-goals/{goal_id}", status_code=204)
def delete_goal(goal_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = owned_or_404(db, SavingsGoal, goal_id, user.id); db.delete(item); db.commit(); bust_cache(user.id)


@router.get("/api/v1/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    key = f"billpay:dashboard:{user.id}"
    try:
        cached = redis_client.get(key)
        if cached: return __import__("json").loads(cached)
    except Exception as exc:
        logger.debug("Dashboard cache read failed: %s", exc)
    bills = db.query(Bill).filter(Bill.user_id == user.id).all()
    subscriptions = db.query(Subscription).filter(Subscription.user_id == user.id, Subscription.is_active.is_(True)).all()
    goals = db.query(SavingsGoal).filter(SavingsGoal.user_id == user.id).all()
    now = datetime.now(timezone.utc)
    upcoming = sorted([b for b in bills if not b.is_paid and b.due_date >= now], key=lambda b: b.due_date)[:5]
    monthly_subs = sum((s.amount / {"monthly": Decimal(1), "quarterly": Decimal(3), "yearly": Decimal(12)}[s.billing_cycle] for s in subscriptions), Decimal("0.00"))
    month_bills = [b for b in bills if not b.is_paid and now <= b.due_date <= now + timedelta(days=30)]
    result = {"upcoming_bills_total": float(round(sum((b.amount for b in bills if not b.is_paid), Decimal("0.00")), 2)),
              "monthly_subscription_total": float(round(monthly_subs, 2)), "monthly_expenses": float(round(monthly_subs + sum((b.amount for b in month_bills), Decimal("0.00")), 2)),
              "paid_bills": sum(b.is_paid for b in bills), "unpaid_bills": sum(not b.is_paid for b in bills),
              "savings_progress": float(round(sum((g.saved_amount for g in goals), Decimal("0.00")), 2)),
              "upcoming_bills": [BillRead.model_validate(b).model_dump(mode="json") for b in upcoming]}
    try:
        redis_client.setex(key, 60, __import__("json").dumps(result))
    except Exception as exc:
        logger.debug("Dashboard cache write failed: %s", exc)
    return result


@router.get("/api/v1/dashboard/summary")
def dashboard_summary(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return dashboard(db, user)


@router.get("/api/v1/notifications")
def notifications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    now = datetime.now(timezone.utc); limit = now + timedelta(days=30)
    bills = db.query(Bill).filter(Bill.user_id == user.id, Bill.is_paid.is_(False), Bill.due_date <= limit).order_by(Bill.due_date).all()
    renewals = db.query(Subscription).filter(Subscription.user_id == user.id, Subscription.is_active.is_(True), Subscription.next_billing_date <= limit).order_by(Subscription.next_billing_date).all()
    return {"items": ([{"type": "overdue_bill" if b.due_date < now else "upcoming_bill", "id": b.id, "title": b.bill_name, "amount": b.amount, "date": b.due_date} for b in bills] +
                       [{"type": "subscription_renewal", "id": s.id, "title": s.service_name, "amount": s.amount, "date": s.next_billing_date} for s in renewals])}
