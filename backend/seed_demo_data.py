"""Seed fictional BillPay users and related records without changing existing data.

Run from ``backend`` with ``python seed_demo_data.py``. Demo passwords are read
from the local-only ``docs/DEMO_CREDENTIALS.md`` file and Argon2-hashed before
they are saved. The credentials file is intentionally gitignored.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.auth.security import hash_password
from app.database import SessionLocal
from app.models import Bill, Payment, SavingsGoal, Subscription, User


ROOT = Path(__file__).resolve().parent.parent
CREDENTIALS_FILE = ROOT / "docs" / "DEMO_CREDENTIALS.md"

DEMO_USERS = [
    ("Arun Nair", "arun.demo@billpay.test"),
    ("Maya Iyer", "maya.demo@billpay.test"),
    ("Rahul Menon", "rahul.demo@billpay.test"),
    ("Priya Sharma", "priya.demo@billpay.test"),
    ("Karan Mehta", "karan.demo@billpay.test"),
    ("Ananya Rao", "ananya.demo@billpay.test"),
    ("Vikram Das", "vikram.demo@billpay.test"),
    ("Neha Kapoor", "neha.demo@billpay.test"),
    ("Sanjay Pillai", "sanjay.demo@billpay.test"),
    ("Isha Kulkarni", "isha.demo@billpay.test"),
]

BILL_TEMPLATES = [
    ("Electricity", "electricity", "NorthGrid Power", 1450.0, 3),
    ("Water", "water", "ClearSpring Water", 540.0, 8),
    ("Internet", "internet", "BrightWave Broadband", 999.0, 13),
    ("Mobile recharge", "mobile", "FictionTel", 399.0, 18),
    ("Gas", "gas", "CityFlame Gas", 870.0, 23),
]

SUBSCRIPTION_TEMPLATES = [
    ("Netflix", "entertainment", 649.0, "monthly"),
    ("Spotify", "entertainment", 119.0, "monthly"),
    ("YouTube Premium", "entertainment", 149.0, "monthly"),
    ("Amazon Prime", "entertainment", 1499.0, "yearly"),
    ("Cloud Storage", "software", 699.0, "yearly"),
]

GOAL_TEMPLATES = [
    ("Emergency fund", 50000.0),
    ("Laptop purchase", 85000.0),
    ("Vacation", 60000.0),
    ("Education", 120000.0),
]


def load_demo_passwords() -> dict[str, str]:
    if not CREDENTIALS_FILE.is_file():
        raise FileNotFoundError(
            f"Missing local demo credentials file: {CREDENTIALS_FILE}"
        )
    passwords: dict[str, str] = {}
    for line in CREDENTIALS_FILE.read_text(encoding="utf-8").splitlines():
        if not line.lstrip().startswith("|") or set(line.replace("|", "").strip()) <= {"-", ":", " "}:
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) >= 2 and "@" in cells[0] and cells[0].lower() != "email":
            passwords[cells[0].lower()] = cells[1]

    missing = [email for _, email in DEMO_USERS if not passwords.get(email)]
    if missing:
        raise ValueError(
            "The local credentials file needs passwords for: " + ", ".join(missing)
        )
    return passwords


def increment(summary: dict[str, dict[str, int]], table: str, outcome: str) -> None:
    summary[table][outcome] += 1


def seed_demo_data() -> dict[str, dict[str, int]]:
    passwords = load_demo_passwords()
    summary = {
        table: {"inserted": 0, "skipped": 0}
        for table in ("users", "bills", "payments", "subscriptions", "savings_goals")
    }

    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        demo_accounts: list[tuple[User, int]] = []

        for user_index, (full_name, email) in enumerate(DEMO_USERS):
            user = db.query(User).filter(User.email == email).first()
            if user is None:
                user = User(
                    full_name=full_name,
                    email=email,
                    hashed_password=hash_password(passwords[email]),
                    is_active=True,
                )
                db.add(user)
                db.flush()
                increment(summary, "users", "inserted")
            else:
                # Existing account fields, including its password, remain untouched.
                increment(summary, "users", "skipped")
            demo_accounts.append((user, user_index))

        for user, user_index in demo_accounts:
            for bill_index, (name, category, provider, base_amount, due_offset) in enumerate(BILL_TEMPLATES):
                bill = db.query(Bill).filter(
                    Bill.user_id == user.id,
                    Bill.bill_name == name,
                ).first()
                if bill is None:
                    # Vary paid status and amounts by account, without changing
                    # any bill that may already exist.
                    is_paid = (user_index + bill_index) % 3 == 0
                    bill = Bill(
                        user_id=user.id,
                        bill_name=name,
                        bill_type=category,
                        provider=provider,
                        amount=round(base_amount + 37.0 * user_index + 11.0 * bill_index, 2),
                        due_date=now + timedelta(days=due_offset + user_index % 6),
                        is_paid=is_paid,
                    )
                    db.add(bill)
                    db.flush()
                    increment(summary, "bills", "inserted")
                else:
                    increment(summary, "bills", "skipped")
                # Only add a successful payment when the associated bill is
                # already marked paid, and never add a second payment to it.
                if bill.is_paid and db.query(Payment.id).filter(
                    Payment.bill_id == bill.id
                ).first() is None:
                    db.add(Payment(
                        user_id=user.id,
                        bill_id=bill.id,
                        amount=bill.amount,
                        payment_method=("UPI", "debit_card", "net_banking")[(user_index + bill_index) % 3],
                        transaction_id=f"SIM-DEMO-{user.id}-{bill.id}",
                        idempotency_key=f"demo-seed-{user.id}-bill-{bill.id}",
                        payment_status="successful",
                        payment_date=now - timedelta(days=1 + ((user_index + bill_index) % 20)),
                    ))
                    increment(summary, "payments", "inserted")
                elif bill.is_paid:
                    increment(summary, "payments", "skipped")

            for sub_index, (service, category, base_amount, cycle) in enumerate(SUBSCRIPTION_TEMPLATES):
                exists = db.query(Subscription.id).filter(
                    Subscription.user_id == user.id,
                    Subscription.service_name == service,
                ).first()
                if exists:
                    increment(summary, "subscriptions", "skipped")
                    continue
                db.add(Subscription(
                    user_id=user.id,
                    service_name=service,
                    category=category,
                    amount=round(base_amount + (user_index % 3) * 10.0, 2),
                    billing_cycle=cycle,
                    next_billing_date=now + timedelta(days=2 + user_index + sub_index * 4),
                    is_active=(user_index + sub_index) % 4 != 0,
                ))
                increment(summary, "subscriptions", "inserted")

            for goal_index, (goal_name, target_amount) in enumerate(GOAL_TEMPLATES):
                exists = db.query(SavingsGoal.id).filter(
                    SavingsGoal.user_id == user.id,
                    SavingsGoal.goal_name == goal_name,
                ).first()
                if exists:
                    increment(summary, "savings_goals", "skipped")
                    continue
                completed = (user_index + goal_index) % 9 == 0
                saved_amount = target_amount if completed else round(
                    target_amount * (0.12 + ((user_index + goal_index) % 6) * 0.11), 2
                )
                db.add(SavingsGoal(
                    user_id=user.id,
                    goal_name=goal_name,
                    target_amount=target_amount,
                    saved_amount=saved_amount,
                    target_date=now + timedelta(days=60 + user_index * 7 + goal_index * 30),
                    status="completed" if completed else ("paused" if (user_index + goal_index) % 7 == 0 else "active"),
                ))
                increment(summary, "savings_goals", "inserted")

        db.commit()
        return summary
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    result = seed_demo_data()
    print("Demo seed complete (all names and activity are fictional):")
    for table, counts in result.items():
        print(f"  {table}: {counts['inserted']} inserted, {counts['skipped']} skipped")
