import json
import logging
from decimal import Decimal
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen
from urllib.parse import urlparse

from sqlalchemy.orm import Session

from app.config import settings
from app.models import Bill, SavingsGoal, Subscription, User

logger = logging.getLogger("billpay.agent")

TOOL_DEFINITIONS = [
    {"type": "function", "function": {"name": "get_upcoming_bills", "description": "List this user's unpaid bills due in the next number of days.", "parameters": {"type": "object", "properties": {"days": {"type": "integer", "minimum": 1, "maximum": 365}}, "required": ["days"], "additionalProperties": False}}},
    {"type": "function", "function": {"name": "calculate_monthly_expenses", "description": "Estimate monthly bills and recurring subscription expenses.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}},
    {"type": "function", "function": {"name": "get_subscription_summary", "description": "Summarize active subscriptions and equivalent monthly spending.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}},
    {"type": "function", "function": {"name": "calculate_savings_progress", "description": "Summarize this user's savings goals, remaining amount, and completion.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}},
    {"type": "function", "function": {"name": "recommend_monthly_savings", "description": "Estimate a monthly contribution for each savings goal, based on its target date or a 12-month pace.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}},
    {"type": "function", "function": {"name": "identify_duplicate_subscriptions", "description": "Find active subscriptions with duplicate service names.", "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}},
]


def run_tool(name: str, args: dict, db: Session, user: User):
    if not isinstance(args, dict):
        raise ValueError("Tool arguments must be an object")
    allowed = {"get_upcoming_bills": {"days"}, "calculate_monthly_expenses": set(),
               "get_subscription_summary": set(), "calculate_savings_progress": set(),
               "recommend_monthly_savings": set(),
               "identify_duplicate_subscriptions": set()}
    if name not in allowed or set(args) - allowed[name]:
        raise ValueError("Unexpected tool arguments")
    if name == "get_upcoming_bills":
        days = args.get("days", 30)
        if not isinstance(days, int) or not 1 <= days <= 365: raise ValueError("days must be between 1 and 365")
        now = datetime.now(timezone.utc)
        rows = db.query(Bill).filter(Bill.user_id == user.id, Bill.is_paid.is_(False), Bill.due_date >= now, Bill.due_date <= now + timedelta(days=days)).order_by(Bill.due_date).all()
        return [{"name": b.bill_name, "amount": float(b.amount), "due_date": b.due_date.isoformat()} for b in rows]
    if name in ("calculate_monthly_expenses", "get_subscription_summary", "identify_duplicate_subscriptions"):
        subscriptions = db.query(Subscription).filter(Subscription.user_id == user.id, Subscription.is_active.is_(True)).all()
        monthly = sum((s.amount / {"monthly": Decimal(1), "quarterly": Decimal(3), "yearly": Decimal(12)}[s.billing_cycle] for s in subscriptions), Decimal("0.00"))
        if name == "get_subscription_summary": return {"active_count": len(subscriptions), "monthly_total": float(round(monthly, 2)), "yearly_total": float(round(monthly * 12, 2))}
        if name == "identify_duplicate_subscriptions":
            grouped = {}
            for s in subscriptions: grouped.setdefault(s.service_name.casefold().strip(), []).append(s.service_name)
            return [names[0] for names in grouped.values() if len(names) > 1]
        bills = db.query(Bill).filter(Bill.user_id == user.id, Bill.is_paid.is_(False)).all()
        return {"active_subscription_monthly": float(round(monthly, 2)), "unpaid_bill_total": float(round(sum((b.amount for b in bills), Decimal("0.00")), 2))}
    if name == "calculate_savings_progress":
        goals = db.query(SavingsGoal).filter(SavingsGoal.user_id == user.id).all()
        return [{"name": g.goal_name, "target": float(g.target_amount), "saved": float(g.saved_amount),
                 "remaining": float(max(g.target_amount-g.saved_amount, Decimal(0))),
                 "completion_percent": round(min(float(g.saved_amount/g.target_amount*100), 100), 1)} for g in goals]
    if name == "recommend_monthly_savings":
        goals = db.query(SavingsGoal).filter(SavingsGoal.user_id == user.id).all()
        today = datetime.now(timezone.utc).date()
        recommendations = []
        for goal in goals:
            remaining = max(goal.target_amount - goal.saved_amount, Decimal(0))
            months = max((goal.target_date.date() - today).days / 30, 1) if goal.target_date else 12
            recommendations.append({"name": goal.goal_name, "remaining": remaining,
                                    "monthly_contribution": float(round(remaining / Decimal(str(months)), 2)),
                                    "assumption": "target date" if goal.target_date else "12-month pace"})
        return recommendations
    raise ValueError("Unsupported tool")


def answer(message: str, db: Session, user: User):
    api_key = settings.OPENAI_API_KEY
    endpoint = settings.OPENAI_BASE_URL.rstrip("/")
    if not endpoint.endswith("/chat/completions"):
        endpoint += "/chat/completions"
    parsed_endpoint = urlparse(endpoint)
    if api_key and (parsed_endpoint.scheme not in {"https", "http"} or (parsed_endpoint.scheme == "http" and parsed_endpoint.hostname not in {"localhost", "127.0.0.1", "::1"})):
        logger.warning("LLM provider endpoint is invalid; using local assistant")
        api_key = None
    if api_key:
        body = {"model": settings.OPENAI_MODEL, "messages": [
            {"role": "system", "content": "You are BillPay's financial assistant. Use tools for user-specific numbers. Give practical, cautious explanations. Never initiate or claim payments."},
            {"role": "user", "content": message}], "tools": TOOL_DEFINITIONS, "tool_choice": "auto"}
        req = Request(endpoint, data=json.dumps(body).encode(), headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"})
        try:
            # urlparse validation above only permits HTTPS or local-only HTTP.
            with urlopen(req, timeout=25) as resp:  # nosec
                result = json.loads(resp.read())
            choice = result["choices"][0]["message"]
            used = []
            for call in choice.get("tool_calls", []):
                name = call["function"]["name"]
                args = json.loads(call["function"].get("arguments") or "{}")
                value = run_tool(name, args, db, user)
                used.append(name)
                body["messages"].extend([choice, {"role": "tool", "tool_call_id": call["id"], "content": json.dumps(value)}])
            if used:
                req = Request(endpoint, data=json.dumps({**body, "tool_choice": "none"}).encode(), headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"})
                # urlparse validation above only permits HTTPS or local-only HTTP.
                with urlopen(req, timeout=25) as resp:  # nosec
                    result = json.loads(resp.read())
                choice = result["choices"][0]["message"]
            if choice.get("content"): return choice["content"], "llm", used
        except Exception:
            logger.exception("AI provider request failed; using local assistant fallback")
    # Local fallback still calls validated, user-scoped finance tools.
    lower = message.casefold()
    if any(word in lower for word in ("bill", "due", "upcoming")):
        value = run_tool("get_upcoming_bills", {"days": 30}, db, user)
        answer_text = f"You have {len(value)} unpaid bill(s) due within 30 days. " + ("; ".join(f"{x['name']}: {x['amount']:.2f} due {x['due_date'][:10]}" for x in value) if value else "There are no bills due in that period.")
        used = ["get_upcoming_bills"]
    elif any(word in lower for word in ("goal", "save", "saving")):
        value = run_tool("calculate_savings_progress", {}, db, user)
        plans = run_tool("recommend_monthly_savings", {}, db, user)
        planned = {x["name"]: x for x in plans}
        answer_text = f"You have {len(value)} savings goal(s). " + ("; ".join(f"{x['name']} is {x['completion_percent']}% complete with {x['remaining']:.2f} remaining; aim for {planned[x['name']]['monthly_contribution']:.2f} per month ({planned[x['name']]['assumption']})" for x in value) if value else "Create a goal to start tracking progress.")
        used = ["calculate_savings_progress", "recommend_monthly_savings"]
    elif any(word in lower for word in ("subscription", "recurring", "duplicate")):
        value = run_tool("get_subscription_summary", {}, db, user)
        duplicates = run_tool("identify_duplicate_subscriptions", {}, db, user)
        answer_text = f"Active subscriptions: {value['active_count']}; estimated spend {value['monthly_total']:.2f} per month ({value['yearly_total']:.2f} per year)." + (f" Review possible duplicates: {', '.join(duplicates)}." if duplicates else " No matching duplicate names found.")
        used = ["get_subscription_summary", "identify_duplicate_subscriptions"]
    else:
        value = run_tool("calculate_monthly_expenses", {}, db, user)
        answer_text = f"Your active subscriptions are estimated at {value['active_subscription_monthly']:.2f} per month. You have {value['unpaid_bill_total']:.2f} in unpaid bills. Ask me about bills, subscriptions, or savings goals for more detail."
        used = ["calculate_monthly_expenses"]
    return answer_text, "local", used
