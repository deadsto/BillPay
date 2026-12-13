from pathlib import Path

from alembic import command
from alembic.config import Config

from app.database import Base, engine
from app.models import User, Bill, Payment, Subscription, SavingsGoal

CORE_TABLES = [User.__table__, Bill.__table__, Payment.__table__,
               Subscription.__table__, SavingsGoal.__table__]


def initialize_database() -> None:
    print("Creating core BillPay tables and applying migrations...")
    Base.metadata.create_all(bind=engine, tables=CORE_TABLES)
    config = Config(str(Path(__file__).resolve().parent / "alembic.ini"))
    command.upgrade(config, "head")
    print("Database schema is current. Existing rows were preserved.")


if __name__ == "__main__":
    initialize_database()
