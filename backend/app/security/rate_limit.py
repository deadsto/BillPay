from collections import defaultdict
from threading import Lock
import time

from fastapi import HTTPException, Request, status

from app.config import settings
from app.database import redis_client

_WINDOW_SECONDS = 60
_local_counts: dict[tuple[str, str, int], int] = defaultdict(int)
_local_lock = Lock()
_INCREMENT_SCRIPT = """
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
"""


def enforce_rate_limit(request: Request, scope: str, maximum: int) -> None:
    """Apply a fixed-window limit using Redis, with a bounded-process fallback."""
    now = int(time.time())
    window = now // _WINDOW_SECONDS
    client = request.client.host if request.client else "unknown"
    key = f"billpay:rate:{scope}:{client}:{window}"
    try:
        count = int(redis_client.eval(_INCREMENT_SCRIPT, 1, key, _WINDOW_SECONDS + 2))
    except Exception:
        # Continue protecting a single-process development API if Redis is down.
        # Old buckets are pruned on every fallback call to bound memory usage.
        with _local_lock:
            expired = [entry for entry in _local_counts if entry[2] < window - 1]
            for entry in expired:
                _local_counts.pop(entry, None)
            local_key = (scope, client, window)
            _local_counts[local_key] += 1
            count = _local_counts[local_key]
    if count > maximum:
        retry_after = _WINDOW_SECONDS - (now % _WINDOW_SECONDS)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please try again shortly.",
            headers={"Retry-After": str(retry_after)},
        )


def auth_rate_limit(request: Request) -> None:
    enforce_rate_limit(request, "auth", settings.RATE_LIMIT_AUTH_PER_MINUTE)


def ai_rate_limit(request: Request) -> None:
    enforce_rate_limit(request, "ai", settings.RATE_LIMIT_AI_PER_MINUTE)
