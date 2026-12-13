from datetime import datetime, timedelta, timezone
import json

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.config import settings
from app.services import financial_agent
from app.models import Bill, SavingsGoal, Subscription, User
from app.services.financial_agent import run_tool


def session_with_data():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    user = User(full_name="Test User", email="test@example.com", hashed_password="not-a-real-password-hash")
    other = User(full_name="Other User", email="other@example.com", hashed_password="not-a-real-password-hash")
    session.add_all([user, other]); session.commit()
    session.add_all([
        Bill(user_id=user.id, bill_name="Power", bill_type="electricity", amount=80, due_date=datetime.now(timezone.utc)+timedelta(days=5), is_paid=False),
        Bill(user_id=other.id, bill_name="Private bill", bill_type="water", amount=900, due_date=datetime.now(timezone.utc)+timedelta(days=5), is_paid=False),
        Subscription(user_id=user.id, service_name="Stream", amount=12, billing_cycle="monthly", next_billing_date=datetime.now(timezone.utc)+timedelta(days=10), is_active=True),
        SavingsGoal(user_id=user.id, goal_name="Trip", target_amount=1000, saved_amount=250),
    ]); session.commit()
    return session, user


def test_upcoming_bills_are_user_scoped():
    db, user = session_with_data()
    try:
        rows = run_tool("get_upcoming_bills", {"days": 30}, db, user)
        assert [row["name"] for row in rows] == ["Power"]
    finally:
        db.close()


def test_subscription_summary_and_savings_progress():
    db, user = session_with_data()
    try:
        assert run_tool("get_subscription_summary", {}, db, user)["monthly_total"] == 12
        goal = run_tool("calculate_savings_progress", {}, db, user)[0]
        assert goal["remaining"] == 750
        assert goal["completion_percent"] == 25
        plan = run_tool("recommend_monthly_savings", {}, db, user)[0]
        assert plan["monthly_contribution"] == 62.5
    finally:
        db.close()


def test_tool_arguments_are_validated():
    db, user = session_with_data()
    try:
        try:
            run_tool("get_upcoming_bills", {"days": 9999}, db, user)
        except ValueError:
            pass
        else:
            raise AssertionError("Out-of-range days should be rejected")
    finally:
        db.close()


def test_llm_tool_call_loop_uses_scoped_data_and_summarizes(monkeypatch):
    db, user = session_with_data()
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "unit-test-key")
    monkeypatch.setattr(settings, "OPENAI_BASE_URL", "http://localhost:9999/v1")
    monkeypatch.setattr(settings, "OPENAI_MODEL", "test-model")
    messages = [
        {"choices": [{"message": {"role": "assistant", "tool_calls": [{
            "id": "call-1", "type": "function", "function": {
                "name": "get_upcoming_bills", "arguments": "{\"days\":30}",
            },
        }]}}]},
        {"choices": [{"message": {"content": "Your Power bill is due soon."}}]},
    ]
    sent_requests = []

    class Response:
        def __init__(self, result): self.result = result
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def read(self): return json.dumps(self.result).encode()

    def fake_urlopen(request, timeout):
        sent_requests.append(json.loads(request.data.decode()))
        return Response(messages.pop(0))

    monkeypatch.setattr(financial_agent, "urlopen", fake_urlopen)
    try:
        answer, provider, tools = financial_agent.answer("Which bills are due?", db, user)
        assert answer == "Your Power bill is due soon."
        assert provider == "llm"
        assert tools == ["get_upcoming_bills"]
        assert len(sent_requests) == 2
        assert sent_requests[0]["model"] == "test-model"
        assert sent_requests[1]["tool_choice"] == "none"
        tool_result = next(message for message in sent_requests[1]["messages"] if message.get("role") == "tool")
        assert "Power" in tool_result["content"]
        assert "Private bill" not in tool_result["content"]
    finally:
        db.close()
