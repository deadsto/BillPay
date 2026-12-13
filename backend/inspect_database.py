"""Print BillPay table contents without exposing password hashes."""

from app.database import SessionLocal
from app.models import Bill, Payment, SavingsGoal, Subscription, User


def display(value) -> str:
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


def inspect_database() -> None:
    db = SessionLocal()
    try:
        print("USERS")
        for user in db.query(User).order_by(User.id):
            print(
                f"  id={user.id} | name={user.full_name} | email={user.email} "
                f"| active={user.is_active} | created_at={display(user.created_at)} "
                "| password=securely hashed (value hidden)"
            )

        print("\nBILLS")
        rows = db.query(Bill, User.email).join(User, Bill.user_id == User.id).order_by(Bill.id)
        for bill, email in rows:
            print(
                f"  id={bill.id} | user={email} | name={bill.bill_name} "
                f"| type={bill.bill_type} | provider={bill.provider} "
                f"| amount={bill.amount:.2f} | due={display(bill.due_date)} "
                f"| paid={bill.is_paid}"
            )

        print("\nPAYMENTS")
        rows = db.query(Payment, User.email, Bill.bill_name).join(
            User, Payment.user_id == User.id
        ).join(Bill, Payment.bill_id == Bill.id).order_by(Payment.id)
        for payment, email, bill_name in rows:
            print(
                f"  id={payment.id} | user={email} | bill={bill_name} "
                f"| amount={payment.amount:.2f} | method={payment.payment_method} "
                f"| transaction_id={payment.transaction_id} "
                f"| status={payment.payment_status} | date={display(payment.payment_date)}"
            )

        print("\nSUBSCRIPTIONS")
        rows = db.query(Subscription, User.email).join(
            User, Subscription.user_id == User.id
        ).order_by(Subscription.id)
        for subscription, email in rows:
            print(
                f"  id={subscription.id} | user={email} | service={subscription.service_name} "
                f"| category={subscription.category} | amount={subscription.amount:.2f} "
                f"| cycle={subscription.billing_cycle} "
                f"| next_billing={display(subscription.next_billing_date)} "
                f"| active={subscription.is_active}"
            )

        print("\nSAVINGS GOALS")
        rows = db.query(SavingsGoal, User.email).join(
            User, SavingsGoal.user_id == User.id
        ).order_by(SavingsGoal.id)
        for goal, email in rows:
            print(
                f"  id={goal.id} | user={email} | goal={goal.goal_name} "
                f"| saved={goal.saved_amount:.2f} | target={goal.target_amount:.2f} "
                f"| target_date={display(goal.target_date)} | status={goal.status}"
            )
    finally:
        db.close()


if __name__ == "__main__":
    inspect_database()
