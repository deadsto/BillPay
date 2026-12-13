import base64
import hashlib
import hmac
import json
from decimal import Decimal, ROUND_HALF_UP
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.config import settings


class PaymentProviderError(RuntimeError):
    pass


def create_payment_link(*, amount: Decimal, reference_id: str, description: str) -> dict:
    """Create a Razorpay-hosted payment link; this never marks a payment paid."""
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        raise PaymentProviderError("Razorpay is not configured")
    paise = int((amount * Decimal(100)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    payload = {
        "amount": paise,
        "currency": settings.PAYMENT_CURRENCY.upper(),
        "accept_partial": False,
        "reference_id": reference_id[:40],
        "description": description[:255],
        "notify": {"sms": False, "email": False},
        "reminder_enable": False,
    }
    if settings.FRONTEND_URL.lower().startswith("https://"):
        payload.update({
            "callback_url": f"{settings.FRONTEND_URL.rstrip('/')}/?payment_status=return",
            "callback_method": "get",
        })
    body = json.dumps(payload).encode("utf-8")
    credentials = base64.b64encode(f"{settings.RAZORPAY_KEY_ID}:{settings.RAZORPAY_KEY_SECRET}".encode()).decode()
    request = Request(
        "https://api.razorpay.com/v1/payment_links",
        data=body,
        headers={"Authorization": f"Basic {credentials}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=15) as response:  # nosec B310
            result = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise PaymentProviderError("Unable to create hosted payment link") from exc
    if not isinstance(result, dict) or not result.get("id") or not result.get("short_url"):
        raise PaymentProviderError("Payment provider returned an incomplete response")
    return {"id": result["id"], "short_url": result["short_url"]}


def verify_webhook_signature(body: bytes, signature: str | None) -> bool:
    if not settings.RAZORPAY_WEBHOOK_SECRET or not signature:
        return False
    expected = hmac.new(settings.RAZORPAY_WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)
