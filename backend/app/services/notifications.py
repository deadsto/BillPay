import logging
from decimal import Decimal
import json
import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from html import escape
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session
from cryptography.fernet import Fernet

from app.config import settings
from app.database import SessionLocal
from app.models import Bill, Notification, NotificationDelivery, NotificationPreference, Payment, PushDevice, SavingsGoal, Subscription, User

logger = logging.getLogger("billpay.notifications")


def _insert_ignore(db: Session, model, values: dict, conflict_columns: list[str] | None = None):
    dialect = db.bind.dialect.name
    if dialect == "postgresql":
        return db.execute(postgres_insert(model).values(**values).on_conflict_do_nothing())
    if dialect == "sqlite":
        statement = sqlite_insert(model).values(**values).on_conflict_do_nothing(
            index_elements=conflict_columns)
        return db.execute(statement)
    raise RuntimeError(f"Notification storage is not supported for database dialect: {dialect}")


def preferences_for(db: Session, user_id: int) -> NotificationPreference:
    _insert_ignore(db, NotificationPreference, {"user_id": user_id}, ["user_id"])
    return db.get(NotificationPreference, user_id)


def add_notification(db: Session, *, user_id: int, title: str, message: str,
                     notification_type: str, category: str, related_entity_id: int | None,
                     dedupe_key: str, scheduled_at: datetime | None = None) -> bool:
    prefs = preferences_for(db, user_id)
    enabled = {
        "bill": prefs.bill_reminders,
        "subscription": prefs.subscription_alerts,
        "payment": prefs.payment_updates,
        "savings": prefs.savings_milestones,
    }.get(category, True)
    if not enabled:
        return False
    result = _insert_ignore(db, Notification, {
        "user_id": user_id, "title": title[:180], "message": message, "notification_type": notification_type,
        "category": category, "related_entity_id": related_entity_id, "dedupe_key": dedupe_key,
        "scheduled_at": scheduled_at, "sent_at": datetime.now(timezone.utc),
    }, ["user_id", "dedupe_key"])
    if not result.rowcount:
        return False
    notification = db.query(Notification).filter(Notification.user_id == user_id,
        Notification.dedupe_key == dedupe_key).first()
    if notification:
        if prefs.email_enabled:
            _insert_ignore(db, NotificationDelivery, {"notification_id": notification.id, "user_id": user_id,
                "channel": "email", "destination_key": "account"}, ["notification_id", "channel", "destination_key"])
        if prefs.push_enabled:
            for device in db.query(PushDevice).filter(PushDevice.user_id == user_id).all():
                _insert_ignore(db, NotificationDelivery, {"notification_id": notification.id, "user_id": user_id,
                    "channel": "push", "destination_key": device.token_hash},
                    ["notification_id", "channel", "destination_key"])
    return True


def encrypt_push_token(token: str) -> str:
    if not settings.PUSH_TOKEN_ENCRYPTION_KEY:
        raise RuntimeError("Push token encryption is not configured")
    return Fernet(settings.PUSH_TOKEN_ENCRYPTION_KEY.encode("ascii")).encrypt(token.encode("utf-8")).decode("ascii")


def decrypt_push_token(ciphertext: str) -> str:
    if not settings.PUSH_TOKEN_ENCRYPTION_KEY:
        raise RuntimeError("Push token encryption is not configured")
    return Fernet(settings.PUSH_TOKEN_ENCRYPTION_KEY.encode("ascii")).decrypt(ciphertext.encode("ascii")).decode("utf-8")


def add_subscription_spend_summary(db: Session, user_id: int, subscription_id: int, transition_id: str) -> bool:
    subscriptions = db.query(Subscription).filter(Subscription.user_id == user_id, Subscription.is_active.is_(True)).all()
    monthly = sum((item.amount / {"monthly": Decimal(1), "quarterly": Decimal(3), "yearly": Decimal(12)}[item.billing_cycle] for item in subscriptions), Decimal("0.00"))
    yearly = monthly * 12
    return add_notification(db, user_id=user_id, title="Subscription spending updated",
        message=f"Your active subscriptions are projected at ₹{monthly:,.2f} per month and ₹{yearly:,.2f} per year.",
        notification_type="subscription_spend_summary", category="subscription", related_entity_id=subscription_id,
        dedupe_key=f"subscription:{subscription_id}:spending:{transition_id}")


def send_email_notification(to_email: str, notification: Notification, user_name: str | None = None) -> None:
    if not settings.SMTP_HOST or not settings.SMTP_FROM_EMAIL:
        raise RuntimeError("SMTP is not configured")
    message = EmailMessage()
    message["Subject"] = f"BillPay update: {notification.title}"
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = to_email
    greeting = f"Hi {user_name.strip()}," if user_name and user_name.strip() else "Hi there,"
    plain_message = f"{greeting}\n\n{notification.message}\n\nOpen BillPay to review this update.\n\nBillPay"
    message.set_content(plain_message)
    message.add_alternative(
        "<!doctype html><html><body style='margin:0;background:#f4f7fb;font-family:Arial,sans-serif;color:#172033'>"
        "<div style='max-width:560px;margin:32px auto;background:#fff;border:1px solid #e5eaf1;border-radius:18px;padding:30px'>"
        "<div style='font-size:24px;font-weight:800;color:#243b64'>BillPay<span style='color:#3978f6'>.</span></div>"
        f"<p style='font-size:15px;line-height:1.7;color:#172033'>{escape(greeting)}</p>"
        f"<h1 style='font-size:22px;margin:26px 0 12px'>{escape(notification.title)}</h1>"
        f"<p style='font-size:15px;line-height:1.7;color:#596579'>{escape(notification.message)}</p>"
        "<p style='font-size:13px;color:#8792a6;margin-top:30px'>Sign in to BillPay to review your account.</p>"
        "<p style='font-size:14px;color:#172033;margin-top:24px'>BillPay</p></div></body></html>",
        subtype="html")

    def send(smtp):
        refused = smtp.send_message(message)
        if refused:
            raise smtplib.SMTPRecipientsRefused(refused)

    context = ssl.create_default_context()
    if settings.SMTP_PORT == 465:
        with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15, context=context) as smtp:
            if settings.SMTP_USERNAME:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD or "")
            send(smtp)
    else:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            smtp.ehlo()
            smtp.starttls(context=context)
            smtp.ehlo()
            if settings.SMTP_USERNAME:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD or "")
            send(smtp)


def send_expo_push(token: str, notification: Notification) -> dict:
    payload = {"to": token, "title": notification.title, "body": notification.message[:900],
               "sound": "default", "data": {"notificationId": notification.id,
                   "category": notification.category, "relatedEntityId": notification.related_entity_id}}
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if settings.EXPO_ACCESS_TOKEN:
        headers["Authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"
    request = Request("https://exp.host/--/api/v2/push/send", data=json.dumps(payload).encode(), headers=headers, method="POST")
    try:
        with urlopen(request, timeout=15) as response:  # nosec B310
            result = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as exc:
        raise RuntimeError("Expo push service request failed") from exc
    ticket = (result.get("data") or [{}])[0]
    if ticket.get("status") != "ok":
        reason = (ticket.get("details") or {}).get("error")
        if reason == "DeviceNotRegistered":
            return {"invalid_device": True}
        raise RuntimeError("Expo push service rejected the notification")
    return {"invalid_device": False}


def dispatch_notification_deliveries(limit: int = 30) -> dict[str, int]:
    db = SessionLocal()
    result = {"sent": 0, "retrying": 0, "blocked": 0, "failed": 0}
    try:
        now = datetime.now(timezone.utc)
        if db.bind.dialect.name == "postgresql" and not db.execute(
                text("SELECT pg_try_advisory_xact_lock(:lock_id)"), {"lock_id": 71420320}).scalar():
            return result
        rows = (db.query(NotificationDelivery).filter(
            NotificationDelivery.status.in_(["pending", "retry", "blocked"]),
            NotificationDelivery.next_attempt_at <= now)
            .order_by(NotificationDelivery.id).with_for_update(skip_locked=True).limit(limit).all())
        for delivery in rows:
            notification = db.query(Notification).filter(Notification.id == delivery.notification_id,
                Notification.user_id == delivery.user_id).first()
            prefs = db.get(NotificationPreference, delivery.user_id)
            if notification is None or prefs is None:
                delivery.status = "failed"
                delivery.last_error = "Notification or preferences no longer exist"
                result["failed"] += 1
                continue
            if (delivery.channel == "email" and not prefs.email_enabled) or (delivery.channel == "push" and not prefs.push_enabled):
                delivery.status = "cancelled"
                continue
            delivery.attempts += 1
            try:
                if delivery.channel == "email":
                    user = db.query(User).filter(User.id == delivery.user_id).first()
                    if not settings.SMTP_HOST or not settings.SMTP_FROM_EMAIL:
                        delivery.status, delivery.last_error = "blocked", "SMTP provider is not configured"
                        result["blocked"] += 1
                    elif user is None:
                        delivery.status, delivery.last_error = "failed", "Account no longer exists"
                        result["failed"] += 1
                    else:
                        send_email_notification(user.email, notification, user.full_name)
                        delivery.status, delivery.last_error, delivery.sent_at = "sent", None, now
                        result["sent"] += 1
                elif delivery.channel == "push":
                    device = db.query(PushDevice).filter(PushDevice.user_id == delivery.user_id,
                        PushDevice.token_hash == delivery.destination_key).first()
                    if not settings.EXPO_PUSH_ENABLED or not settings.PUSH_TOKEN_ENCRYPTION_KEY:
                        delivery.status, delivery.last_error = "blocked", "Expo push is not configured"
                        result["blocked"] += 1
                    elif device is None:
                        delivery.status, delivery.last_error = "failed", "Push device is no longer registered"
                        result["failed"] += 1
                    else:
                        ticket = send_expo_push(decrypt_push_token(device.token_ciphertext), notification)
                        if ticket["invalid_device"]:
                            db.delete(device)
                            delivery.status, delivery.last_error = "failed", "Expo reported the device token as invalid"
                            result["failed"] += 1
                        else:
                            delivery.status, delivery.last_error, delivery.sent_at = "sent", None, now
                            result["sent"] += 1
                else:
                    delivery.status, delivery.last_error = "failed", "Unsupported notification channel"
                    result["failed"] += 1
                if delivery.status == "blocked":
                    delivery.next_attempt_at = now + timedelta(hours=1)
            except Exception as exc:
                delivery.last_error = type(exc).__name__
                if delivery.attempts >= 5:
                    delivery.status = "failed"
                    result["failed"] += 1
                else:
                    delivery.status = "retry"
                    delivery.next_attempt_at = now + timedelta(seconds=min(3600, 30 * (2 ** delivery.attempts)))
                    result["retrying"] += 1
                logger.warning("notification_delivery_failed delivery_id=%s channel=%s error=%s",
                               delivery.id, delivery.channel, type(exc).__name__)
        db.commit()
        return result
    except Exception:
        db.rollback()
        logger.exception("notification_delivery_dispatch_failed")
        raise
    finally:
        db.close()


def process_financial_event(event: dict) -> None:
    """Idempotently materialize supported RabbitMQ domain events into user alerts."""
    db = SessionLocal()
    try:
        user_id = int(event["user_id"])
        payload = event.get("payload", {})
        kind = event["event_type"]
        entity_id = None
        category = "payment"
        title = message = ""
        if kind in {"payment_created", "payment_completed", "payment_failed", "payment_status_changed"}:
            payment = db.query(Payment).filter(Payment.id == int(payload["payment_id"]), Payment.user_id == user_id).first()
            if payment is None:
                return
            bill = db.query(Bill).filter(Bill.id == payment.bill_id, Bill.user_id == user_id).first()
            entity_id = payment.id
            status = payment.payment_status
            category = "payment"
            title = {"successful": "Payment successful", "failed": "Payment failed", "pending": "Payment pending"}.get(status, "Payment updated")
            label = "simulated demo payment" if status == "successful" and str(payment.transaction_id or "").startswith("SIM-") else "payment"
            message = f"₹{payment.amount:,.2f} {label} for {bill.bill_name if bill else 'your bill'}. Reference: {payment.transaction_id or 'not available'}."
            type_name = f"payment_{status}"
            dedupe = f"payment:{payment.id}:{status}"
        elif kind == "savings_goal_progressed":
            goal = db.query(SavingsGoal).filter(SavingsGoal.id == int(payload["goal_id"]), SavingsGoal.user_id == user_id).first()
            if goal is None or not goal.target_amount:
                return
            category = "savings"
            entity_id = goal.id
            percent = min(int(goal.saved_amount / goal.target_amount * 100), 100)
            for milestone in (25, 50, 75, 100):
                if percent >= milestone:
                    add_notification(db, user_id=user_id, title=f"{milestone}% of your goal reached",
                                     message=f"Great progress! You have completed {milestone}% of your {goal.goal_name} savings goal.",
                                     notification_type="savings_milestone", category=category,
                                     related_entity_id=goal.id, dedupe_key=f"goal:{goal.id}:milestone:{milestone}")
            db.commit()
            return
        elif kind in {"subscription_created", "subscription_updated"}:
            service_name = str(payload.get("service_name", "Subscription"))
            subscription_id = int(payload["subscription_id"])
            subscription = db.query(Subscription).filter(Subscription.id == subscription_id, Subscription.user_id == user_id).first()
            if subscription is None:
                return
            if kind == "subscription_updated":
                state = "active" if subscription.is_active else "inactive"
                transition_id = payload.get("transition_id", event["event_id"])
                if payload.get("status_changed", True):
                    add_notification(db, user_id=user_id, title=f"{subscription.service_name} marked {state}",
                                     message=f"Your {subscription.service_name} subscription is now {state}.",
                                     notification_type="subscription_status", category="subscription",
                                     related_entity_id=subscription.id,
                                     dedupe_key=f"subscription:{subscription.id}:status:{transition_id}")
                if payload.get("spending_changed"):
                    add_subscription_spend_summary(db, user_id, subscription.id, transition_id)
                db.commit()
                return
            if subscription.is_active:
                add_subscription_spend_summary(db, user_id, subscription.id, "created")
            if not subscription.is_active:
                category, type_name, entity_id = "subscription", "subscription_inactive", subscription.id
                title, message = f"{subscription.service_name} marked inactive", f"Your {subscription.service_name} subscription is now inactive."
                dedupe = f"subscription:{subscription.id}:inactive"
            else:
                duplicates = db.query(Subscription).filter(Subscription.user_id == user_id,
                    Subscription.is_active.is_(True), Subscription.service_name.ilike(service_name)).count()
                if duplicates < 2:
                    db.commit()
                    return
                category, type_name, entity_id = "subscription", "subscription_duplicate", subscription.id
                title = "Possible duplicate subscription"
                message = f"You have more than one active {service_name} subscription. Review your subscriptions."
                dedupe = f"subscription-duplicate:{service_name.casefold()}"
        else:
            return
        add_notification(db, user_id=user_id, title=title, message=message, notification_type=type_name,
                         category=category, related_entity_id=entity_id,
                         dedupe_key=dedupe)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("notification_event_failed event_id=%s", event.get("event_id"))
        raise
    finally:
        db.close()


def schedule_bill_reminder(db: Session, bill: Bill, now: datetime | None = None) -> bool:
    """Create an idempotent reminder for a bill due tomorrow, today, or overdue."""
    if bill.is_paid:
        return False
    prefs = preferences_for(db, bill.user_id)
    try:
        zone = ZoneInfo(prefs.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        zone = timezone.utc
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    due = bill.due_date if bill.due_date.tzinfo else bill.due_date.replace(tzinfo=timezone.utc)
    local_due = due.astimezone(zone)
    days = (local_due.date() - current.astimezone(zone).date()).days
    if days not in (7, 3, 1, 0) and days >= 0:
        return False

    if days >= 0:
        key_day = str(days)
        type_name = "bill_due" if days == 0 else f"bill_due_{days}d"
        title = "Bill due today" if days == 0 else "Bill due tomorrow" if days == 1 else f"Bill due in {days} days"
        when = "today" if days == 0 else "tomorrow" if days == 1 else f"in {days} days"
    else:
        key_day, type_name, title, when = "overdue", "bill_overdue", "Bill payment overdue", "was due"
    provider = f" from {bill.provider}" if bill.provider else ""
    if days < 0:
        message = (f"Your {bill.bill_name} bill{provider} of ₹{bill.amount:,.2f} was due on "
                   f"{local_due.strftime('%d %b %Y')}. Please check its payment status.")
    else:
        message = (f"Your {bill.bill_name} bill{provider} of ₹{bill.amount:,.2f} is due {when} "
                   f"({local_due.strftime('%d %b %Y')}). If you enabled autopay with the bill provider, "
                   "it may debit your payment method on the due date. BillPay does not initiate bill autopay.")
    return add_notification(db, user_id=bill.user_id, title=title, message=message,
        notification_type=type_name, category="bill", related_entity_id=bill.id,
        dedupe_key=f"bill:{bill.id}:reminder:{key_day}", scheduled_at=due)


def run_scheduled_notifications() -> dict[str, int]:
    """Create due bill/renewal alerts once; safe to run repeatedly and concurrently."""
    db = SessionLocal()
    inserted = {"bill": 0, "subscription": 0}
    try:
        if db.bind.dialect.name == "postgresql" and not db.execute(
                text("SELECT pg_try_advisory_xact_lock(:lock_id)"), {"lock_id": 71420319}).scalar():
            return inserted
        now = datetime.now(timezone.utc)
        prefs_by_user = {p.user_id: p for p in db.query(NotificationPreference).all()}
        bills = db.query(Bill).filter(Bill.is_paid.is_(False), Bill.due_date <= now + timedelta(days=8)).all()
        for bill in bills:
            if schedule_bill_reminder(db, bill, now):
                inserted["bill"] += 1
        subscriptions = db.query(Subscription).filter(Subscription.is_active.is_(True),
            Subscription.next_billing_date <= now + timedelta(days=8)).all()
        for sub in subscriptions:
            prefs = prefs_by_user.get(sub.user_id)
            try:
                zone = ZoneInfo(prefs.timezone if prefs else "UTC")
            except (ZoneInfoNotFoundError, ValueError):
                zone = timezone.utc
            renewal = sub.next_billing_date if sub.next_billing_date.tzinfo else sub.next_billing_date.replace(tzinfo=timezone.utc)
            days = (renewal.astimezone(zone).date() - now.astimezone(zone).date()).days
            if days not in (3, 1, 0):
                continue
            when = "today" if days == 0 else f"in {days} days"
            renewal_date = renewal.astimezone(zone).strftime('%d %b %Y')
            cycle = sub.billing_cycle.replace("_", " ")
            amount = f"₹{sub.amount:,.2f}"
            message = (
                f"Your {sub.service_name} subscription is scheduled to renew on {renewal_date} "
                f"({when}). The listed {cycle} amount is {amount}. If autopay is enabled with "
                f"{sub.service_name}, that service may charge the amount on the renewal date. "
                "BillPay does not initiate subscription autopay; check the service's own billing settings."
            )
            if add_notification(db, user_id=sub.user_id, title=f"{sub.service_name} renews {when}",
                                message=message,
                                notification_type="subscription_renewal", category="subscription",
                                related_entity_id=sub.id, dedupe_key=f"subscription:{sub.id}:renewal:{renewal.date()}:{days}",
                                scheduled_at=renewal):
                inserted["subscription"] += 1

        goals = db.query(SavingsGoal).filter(SavingsGoal.status == "active", SavingsGoal.target_date.is_not(None),
            SavingsGoal.target_date <= now + timedelta(days=8)).all()
        for goal in goals:
            prefs = prefs_by_user.get(goal.user_id)
            try:
                zone = ZoneInfo(prefs.timezone if prefs else "UTC")
            except (ZoneInfoNotFoundError, ValueError):
                zone = timezone.utc
            deadline = goal.target_date if goal.target_date.tzinfo else goal.target_date.replace(tzinfo=timezone.utc)
            days = (deadline.astimezone(zone).date() - now.astimezone(zone).date()).days
            if days not in (7, 3, 1, 0):
                continue
            when = "today" if days == 0 else f"in {days} days"
            add_notification(db, user_id=goal.user_id, title=f"{goal.goal_name} goal deadline {when}",
                             message=f"Your {goal.goal_name} savings goal deadline is {when}. You have saved ₹{goal.saved_amount:,.2f} of ₹{goal.target_amount:,.2f}.",
                             notification_type="savings_deadline", category="savings", related_entity_id=goal.id,
                             dedupe_key=f"goal:{goal.id}:deadline:{deadline.date()}:{days}", scheduled_at=deadline)
        db.commit()
        logger.info("notification_schedule_scan inserted_bills=%s inserted_subscriptions=%s", inserted["bill"], inserted["subscription"])
        return inserted
    except Exception:
        db.rollback()
        logger.exception("notification_schedule_scan_failed")
        raise
    finally:
        db.close()
