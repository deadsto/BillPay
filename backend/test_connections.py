
from sqlalchemy import text

from app.database import engine, mongo_client, redis_client


def check_postgres():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))

def check_connections():
    print("\nTesting BillPay service connections...\n")
    checks = {
        "PostgreSQL": check_postgres,
        "MongoDB": lambda: mongo_client.admin.command("ping"),
        "Redis": lambda: redis_client.ping(),
    }
    for name, check in checks.items():
        try:
            check()
            print(f"{name}: connected")
        except Exception:
            print(f"{name}: unavailable")
    mongo_client.close()
    redis_client.close()


if __name__ == "__main__":
    check_connections()
