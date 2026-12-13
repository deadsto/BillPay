import hashlib
import hmac
import json
from decimal import Decimal
from types import SimpleNamespace

from app.config import settings
from app.services import razorpay


def test_payment_link_uses_paise_and_disables_provider_notifications(monkeypatch):
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_example")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", "test-secret")
    class Response:
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def read(self): return b'{"id":"plink_test","short_url":"https://rzp.test/pay"}'

    monkeypatch.setattr(razorpay, "urlopen", lambda request, timeout: Response())
    result = razorpay.create_payment_link(amount=Decimal("123.45"), reference_id="bp-reference", description="Electricity")
    assert result == {"id": "plink_test", "short_url": "https://rzp.test/pay"}
    def capture(request, timeout):
        body = json.loads(request.data.decode())
        assert body["amount"] == 12345
        assert body["currency"] == "INR"
        assert body["notify"] == {"sms": False, "email": False}
        assert request.get_header("Authorization").startswith("Basic ")
        return Response()
    monkeypatch.setattr(razorpay, "urlopen", capture)
    razorpay.create_payment_link(amount=Decimal("123.45"), reference_id="bp-reference", description="Electricity")


def test_webhook_signature_is_constant_time_verified(monkeypatch):
    monkeypatch.setattr(settings, "RAZORPAY_WEBHOOK_SECRET", "webhook-test-secret")
    body = b'{"event":"payment_link.paid"}'
    signature = hmac.new(b"webhook-test-secret", body, hashlib.sha256).hexdigest()
    assert razorpay.verify_webhook_signature(body, signature)
    assert not razorpay.verify_webhook_signature(body, "0" * 64)
    assert not razorpay.verify_webhook_signature(body, None)
