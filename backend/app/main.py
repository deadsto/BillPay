
from contextlib import asynccontextmanager
import asyncio
import logging
import time
from collections import Counter

import aio_pika
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import Request
from fastapi.responses import PlainTextResponse
from sqlalchemy import text

from app.config import settings
from app.database import engine, mongo_client, redis_client

from app.database import Base
from app.models import User

from app.api.auth import router as auth_router
from app.api.finance import router as finance_router
from app.api.assistant import router as assistant_router
from app.api.notifications import router as notifications_router
from app.events.consumer import consume_events
from app.events.outbox import dispatch_outbox_events
from app.services.notifications import dispatch_notification_deliveries, run_scheduled_notifications


@asynccontextmanager
async def lifespan(app: FastAPI):
    # RabbitMQ is an optional development dependency; its outage must not
    # prevent the HTTP API from serving requests.
    try:
        app.state.rabbitmq = await aio_pika.connect_robust(settings.RABBITMQ_URL)
    except Exception:
        app.state.rabbitmq = None
    app.state.event_consumer_task = None
    if app.state.rabbitmq is not None:
        app.state.event_consumer_task = asyncio.create_task(consume_events(app.state.rabbitmq))
        app.state.event_consumer_task.add_done_callback(
            lambda task: request_logger.error("event_consumer_stopped error=%s", task.exception())
            if not task.cancelled() and task.exception() else None)
    app.state.notification_scheduler_task = asyncio.create_task(notification_scheduler(app))

    yield

    # Close connections when the backend stops
    if app.state.event_consumer_task is not None:
        app.state.event_consumer_task.cancel()
        try:
            await app.state.event_consumer_task
        except asyncio.CancelledError:
            pass
    app.state.notification_scheduler_task.cancel()
    try:
        await app.state.notification_scheduler_task
    except asyncio.CancelledError:
        pass
    if app.state.rabbitmq is not None:
        await app.state.rabbitmq.close()
    mongo_client.close()
    redis_client.close()
    engine.dispose()


app = FastAPI(
    title="BillPay API",
    description="Smart Bill Pay, Subscription Guard and Savings Goal",
    version="1.0.0",
    lifespan=lifespan
)
app.include_router(auth_router)
app.include_router(finance_router)
app.include_router(assistant_router)
app.include_router(notifications_router)


async def notification_scheduler(app):
    interval = max(30, settings.NOTIFICATION_SCAN_INTERVAL_SECONDS)
    while True:
        try:
            published = await dispatch_outbox_events(app)
            result = await asyncio.to_thread(run_scheduled_notifications)
            deliveries = await asyncio.to_thread(dispatch_notification_deliveries)
            request_logger.info("notification_scheduler_complete outbox_published=%s inserted=%s deliveries=%s", published, result, deliveries)
        except Exception:
            request_logger.exception("notification_scheduler_failed")
        await asyncio.sleep(interval)

request_counts = Counter()
request_logger = logging.getLogger("billpay.request")


@app.middleware("http")
async def request_observability(request: Request, call_next):
    started = time.perf_counter()
    status_code = 500
    try:
        response = await call_next(request)
        status_code = response.status_code
        response.headers["X-Request-ID"] = request.headers.get("X-Request-ID", "") or __import__("uuid").uuid4().hex
        return response
    finally:
        route = request.scope.get("route")
        route_path = getattr(route, "path", request.url.path)
        request_counts[(request.method, route_path, status_code)] += 1
        request_logger.info("request method=%s path=%s status=%s duration_ms=%.2f",
                            request.method, route_path, status_code,
                            (time.perf_counter() - started) * 1000)


@app.get("/metrics", include_in_schema=False, response_class=PlainTextResponse)
def metrics():
    lines = ["# HELP billpay_http_requests_total HTTP requests handled by method, path and status.",
             "# TYPE billpay_http_requests_total counter"]
    for (method, path, code), count in request_counts.items():
        safe_path = path.replace('"', "")
        lines.append(f'billpay_http_requests_total{{method="{method}",path="{safe_path}",status="{code}"}} {count}')
    return "\n".join(lines) + "\n"


# CORS configuration for frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    # Permit local development sites opened from phones/tablets on the same
    # private Wi-Fi network. In production, use explicit CORS_ORIGINS only.
    allow_origin_regex=(
        r"^https?://(localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){2}\.\d{1,3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(:\d+)?$"
        if settings.APP_ENV.lower() in {"development", "dev", "local"}
        else None
    ),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "message": "Welcome to BillPay API",
        "status": "running"
    }


@app.get("/health")
async def health_check():
    services = {}

    # PostgreSQL
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        services["postgresql"] = "connected"
    except Exception:
        services["postgresql"] = "disconnected"

    # MongoDB
    try:
        mongo_client.admin.command("ping")
        services["mongodb"] = "connected"
    except Exception:
        services["mongodb"] = "disconnected"

    # Redis
    try:
        redis_client.ping()
        services["redis"] = "connected"
    except Exception:
        services["redis"] = "disconnected"

    # RabbitMQ
    try:
        rabbitmq = app.state.rabbitmq
        if rabbitmq.is_closed:
            raise ConnectionError("RabbitMQ connection is closed")
        services["rabbitmq"] = "connected"
    except Exception:
        services["rabbitmq"] = "disconnected"

    all_connected = all(
        status == "connected"
        for status in services.values()
    )

    return {
        "application": "BillPay",
        "status": "healthy" if all_connected else "degraded",
        "services": services
    }
