from starlette.requests import Request
from fastapi import HTTPException

from app.security import rate_limit


def make_request(host="198.51.100.8"):
    return Request({
        "type": "http", "method": "POST", "scheme": "http", "path": "/auth/login",
        "raw_path": b"/auth/login", "query_string": b"", "headers": [],
        "client": (host, 1234), "server": ("testserver", 80), "root_path": "",
    })


def test_rate_limit_rejects_over_limit_and_reports_retry(monkeypatch):
    count = 0

    def increment(*args):
        nonlocal count
        count += 1
        return count

    monkeypatch.setattr(rate_limit.redis_client, "eval", increment)
    rate_limit.enforce_rate_limit(make_request(), "test", 2)
    rate_limit.enforce_rate_limit(make_request(), "test", 2)
    try:
        rate_limit.enforce_rate_limit(make_request(), "test", 2)
    except HTTPException as error:
        assert error.status_code == 429
        assert int(error.headers["Retry-After"]) > 0
    else:
        raise AssertionError("The request over the configured limit should be rejected")


def test_rate_limit_falls_back_to_process_local_counter(monkeypatch):
    def unavailable(*args):
        raise ConnectionError("Redis unavailable")

    monkeypatch.setattr(rate_limit.redis_client, "eval", unavailable)
    with rate_limit._local_lock:
        rate_limit._local_counts.clear()
    rate_limit.enforce_rate_limit(make_request("203.0.113.5"), "fallback-test", 1)
    try:
        rate_limit.enforce_rate_limit(make_request("203.0.113.5"), "fallback-test", 1)
    except HTTPException as error:
        assert error.status_code == 429
    else:
        raise AssertionError("The local fallback should enforce the configured limit")
