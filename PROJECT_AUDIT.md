# BillPay complete project audit

**Audit date:** 13 December 2026 (implementation follow-up)  
**Scope:** source, tests, configuration, docs, and local service/database checks. The initial audit was read-only; the 13 December follow-up below implements remaining safe items and applies one additive Alembic migration.

## Executive summary

BillPay is a working local Expo/React Native Web + FastAPI modular-monolith demo with PostgreSQL financial data, authenticated user-scoped routes, optional MongoDB/Redis/RabbitMQ integrations, and a read-only financial assistant. It is not a production payment system, an independently deployed microfrontend system, or a connected legacy integration.

There are **40 audit requirements** below. After the implementation follow-up, **26/40 (65.0%)** have verified implementation with no known feature gap (6 complete and tested, 20 implemented but not tested). **6/40 (15.0%)** meet the stricter `COMPLETE AND TESTED` classification. **13 are partial** and **1 is not implemented**. This is an implementation-coverage score, not a claim that 65% of the app has end-to-end test coverage. A compile/typecheck proves static validity; it does not prove the screens work in a browser or that every external service flow succeeds.

### Verification performed

- Backend: `backend/.venv/Scripts/python.exe -m pytest -q` — **28 passed** after implementation follow-up.
- Backend syntax: `python -m compileall -q app tests` — **passed**.
- Static security/style checks: Bandit `-q -r app` — **passed** after reviewing the two fixed HTTPS `urlopen` endpoints. Ruff `check app tests` — **failed with 177 import/style and FastAPI `Depends` convention findings**; no broad automatic formatting was applied. `pip-audit` and `npm audit` were not run.
- Frontend: `npm.cmd run lint` (`tsc --noEmit`) — **passed**; `EXPO_NO_TELEMETRY=1 npm.cmd run build` (`expo export --platform web`) — **passed**. There is no frontend test script or browser/E2E suite in `frontend/package.json`.
- Live read-only checks: `GET http://localhost:8000/health` reported PostgreSQL, MongoDB, Redis, and RabbitMQ connected; `test_connections.py` and `test_rabbitmq.py` also connected successfully. RabbitMQ check created a channel, but did not publish/consume a test event.
- Alembic: migration `20261213_financial_precision` applied successfully and is the current head. Financial amount columns are PostgreSQL `NUMERIC(18,2)`.
- Current PostgreSQL row counts: **13 users, 54 bills, 21 payments, 52 subscriptions, 41 savings goals** (counts unchanged across migration). Ten users have `.test` demo email domains. The migration converts prior float values by rounding to cents; a pre-migration check found no financial values with more than two decimal places. Existing rows were not deleted or reset.
- MongoDB currently has **2 `agent_conversations` documents and 1 `financial_activity` document**. Redis currently has **0** dashboard cache keys; its connection works, but a cache hit/fill/invalidation sequence was not tested.
- Docker CLI inspection/build (`docker compose ps -a`, image build) was blocked by workspace permission to the Docker named pipe. Compose and Dockerfile YAML/source were inspected; service availability was checked through the running API and project scripts instead.
- No external LLM request, real SMTP email, Expo device push, payment provider, or production deployment was exercised. No secrets from `backend/.env` were read or recorded.

### Classification key

- **COMPLETE AND TESTED** — implementation is present and direct automated or live evidence exercised the requirement.
- **IMPLEMENTED BUT NOT TESTED** — implementation is visible in source/configuration, but no direct test of that feature path was run or found.
- **PARTIALLY IMPLEMENTED** — a working slice exists, with a known missing requirement or material limitation.
- **NOT IMPLEMENTED** — no working implementation was found.

## Requirement-by-requirement findings

### 1. Frontend

| # | Requirement and status | Evidence, endpoint(s), and test evidence | Missing work |
|---|---|---|---|
| F1 | Dashboard — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/DashboardScreen.tsx`, `frontend/src/components/SpendingChart.tsx`, `frontend/App.tsx`; uses `/api/v1/dashboard`, bills, payments, subscriptions, goals, and AI insight calls. TypeScript check passed. | No browser interaction, chart-data, loading/error, or responsive visual test. |
| F2 | Authentication — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/AuthScreen.tsx`, `frontend/App.tsx`, `frontend/src/api.ts`; login/register, password visibility, validation, forgot/reset flow call `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`. Backend Argon2/JWT primitives have unit tests. | No route-level register/login/reset test or frontend auth E2E test. Test reset email/link behavior in the intended local and production configurations. |
| F3 | Bills — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/BillsScreen.tsx`, `frontend/App.tsx`; list/create/update/delete and payment actions use `/bills/`, `/bills/{id}`, `/payments/`. | No bill CRUD API integration test or browser form/filter test. |
| F4 | Payments — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/PaymentsScreen.tsx`, `frontend/App.tsx`; reads `/payments/`, `/payments/history`, and `/payments/summary`; payment action posts to `/payments/`. | No endpoint/E2E test. The UI operates on pending/manual or explicitly simulated payments; it cannot move real money. |
| F5 | Subscriptions — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/SubscriptionsScreen.tsx`, `frontend/App.tsx`; `/subscriptions/` collection and item CRUD, renewal and duplicate summaries. | No browser/API tests for validation, duplicate warning, status, or totals. |
| F6 | Savings goals — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/SavingsGoalsScreen.tsx`, `frontend/App.tsx`; goal CRUD and `POST /savings-goals/{goal_id}/contributions`. | No goal route or contribution endpoint tests; no concurrent contribution test. |
| F7 | AI Assistant — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/AssistantScreen.tsx`, `frontend/App.tsx`; submits to `POST /ai/chat` and shows loading/error states. | No client-to-API chat test or end-to-end test against either assistant provider. |
| F8 | Notifications — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/NotificationsProfileScreen.tsx`, `frontend/src/push.ts`, `frontend/App.tsx`; list/count/read/read-all/delete/device registration routes. | Backend notification tests exist, but no frontend notification navigation or actual email/device delivery test. Current database has 0 notification rows. |
| F9 | Settings — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/screens/NotificationsProfileScreen.tsx`, `frontend/App.tsx`; profile via `/auth/me`, preferences via `/notification-preferences`, sign-out and push-device removal. | No settings/profile browser test or end-to-end preference/channel test. |
| F10 | API integration — **IMPLEMENTED BUT NOT TESTED** | `frontend/src/api.ts` adds bearer auth and maps non-2xx errors; API calls are wired in `frontend/App.tsx`. `npm.cmd run lint` passed. | Typechecking does not verify API contracts at runtime. Add mocked/API integration tests for auth, CRUD, error, and token-expiry behavior. |
| F11 | Responsive design — **IMPLEMENTED BUT NOT TESTED** | `frontend/App.tsx` uses window width thresholds for compact layout, sidebar and bottom navigation; screens have compact variants. | No device-size screenshot, accessibility, keyboard, or native-device verification. |

### 2. Backend

| # | Requirement and status | Evidence, endpoint(s), and test evidence | Missing work |
|---|---|---|---|
| B1 | FastAPI architecture — **COMPLETE AND TESTED** | `backend/app/main.py` creates the app, mounts auth/finance/assistant/notification routers, runs lifecycle tasks, and exposes `/health`; live `GET /health` returned healthy with all four services connected. | Add production process/lifecycle and graceful-shutdown integration coverage before deployment. |
| B2 | Registration, login, JWT — **COMPLETE AND TESTED** | `backend/app/api/auth.py`, `backend/app/auth/security.py`, `backend/app/auth/dependencies.py`; `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password`. `backend/tests/test_auth_api.py` tests register/login, duplicate email, and one-time reset token storage; security/JWT unit tests cover hashing and token validation. | Add cases for inactive accounts, expiry, and generic unknown-email behavior; email delivery remains separately unverified. |
| B3 | User-specific authorization — **PARTIALLY IMPLEMENTED** | `backend/app/auth/dependencies.py` resolves the active user; finance routes use `owned_or_404` and query by `user.id`; assistant tools filter by user. `backend/tests/test_financial_agent.py` proves another user's bill is excluded; notification API tests prove read/delete isolation. | No route-level cross-user tests cover bills, payments, subscriptions, goals, dashboard, or push-device operations. Expand isolation tests across all resource routes. |
| B4 | Bills CRUD — **IMPLEMENTED BUT NOT TESTED** | `backend/app/api/finance.py`: `POST/GET /bills/`, `GET/PUT/DELETE /bills/{bill_id}`; ownership checks and paid-history delete conflict are in source. | No direct CRUD/ownership/validation tests. |
| B5 | Payments — **PARTIALLY IMPLEMENTED** | `backend/app/api/finance.py`: `POST/GET /payments/`, `GET /payments/{id}`, `/payments/history`, `/payments/summary`, and signed `POST /payments/webhooks/razorpay`. `backend/tests/test_finance_api.py` tests payment idempotency, bill-owner protection, mocked Razorpay checkout, signed webhook settlement, and duplicate webhook delivery. `backend/app/services/razorpay.py` verifies webhook HMAC and converts INR to paise. Financial columns are now `NUMERIC(18,2)`. | No real Razorpay credentials, public webhook endpoint, sandbox transaction, reconciliation or refunds were exercised. Provider mode must stay disabled until test credentials and callback setup are supplied. |
| B6 | Subscription management — **IMPLEMENTED BUT NOT TESTED** | `backend/app/api/finance.py`: `POST/GET /subscriptions/`, `GET/PUT/DELETE /subscriptions/{id}`; active recurring totals and duplicate review IDs. | No route tests for ownership, status changes, totals, and duplicate matching. |
| B7 | Savings goals/contributions — **IMPLEMENTED BUT NOT TESTED** | `backend/app/api/finance.py`: `POST/GET /savings-goals/`, `GET/PUT/DELETE /savings-goals/{id}`, and `POST /savings-goals/{id}/contributions`; updates status and emits milestone notifications. | No endpoint tests for contribution limits, completion, ownership, or concurrent updates. |
| B8 | Dashboard/BFF endpoints — **IMPLEMENTED BUT NOT TESTED** | `backend/app/api/finance.py`: authenticated `GET /api/v1/dashboard`, `/api/v1/dashboard/summary`, `/api/v1/notifications`; aggregates account data and caches dashboard result. Frontend consumes `/api/v1/dashboard`. | No endpoint/cache behavior test; validate aggregation definitions and cache invalidation after each mutation. |

### 3. Database and infrastructure

| # | Requirement and status | Evidence, endpoint(s), and test evidence | Missing work |
|---|---|---|---|
| D1 | PostgreSQL models, relationships, records — **PARTIALLY IMPLEMENTED** | Models are in `backend/app/models/`; FKs connect each financial row to a user and payments to bills. Live DB has 13 users, 54 bills, 21 payments, 52 subscriptions, 41 goals, including 10 `.test` demo users. Read-only checks found no orphan related records, invalid payment ownership, or successful payment with an unpaid bill. Alembic is at `20261212_merge_notify`. | Models declare foreign keys but no SQLAlchemy `relationship()` navigation. Monetary columns use binary floating point. No DB-level enum/check constraints for statuses; add tests for migration/constraint behavior and migrate money to `NUMERIC`. |
| D2 | MongoDB storage and actual usage — **IMPLEMENTED BUT NOT TESTED** | `backend/app/database.py`, `backend/app/api/assistant.py`, `backend/app/events/consumer.py`; stores AI conversations and idempotent `financial_activity`. Live Mongo has 2 conversation and 1 activity documents; connection ping passed. | Storage is best-effort; no automated Mongo integration tests, retention policy, or failure/recovery test. |
| D3 | Redis caching and invalidation — **IMPLEMENTED BUT NOT TESTED** | `backend/app/api/finance.py`; dashboard key is user-specific with 60-second TTL; finance mutation routes call `bust_cache`. Redis ping passed. | No cache hit/miss/TTL/invalidation tests. There were 0 dashboard keys during audit, so the cache path was not observed live. |
| D4 | RabbitMQ exchanges, queues, publishers, consumers — **PARTIALLY IMPLEMENTED** | `backend/app/events/publisher.py`, `backend/app/events/consumer.py`, `backend/app/events/outbox.py`, `backend/app/models/outbox_event.py`; durable exchange/queues, consumer retry/DLQ, Mongo activity consumer, and SQL transactional outbox. `backend/tests/test_outbox.py` verifies stable event IDs, idempotency and retry when publish is unconfirmed. | No live publish-consume/retry/DLQ integration run against RabbitMQ in this follow-up. |

### 4. Agentic AI

| # | Requirement and status | Evidence, endpoint(s), and test evidence | Missing work |
|---|---|---|---|
| AI1 | Actual LLM integration — **PARTIALLY IMPLEMENTED** | `backend/app/services/financial_agent.py`, `backend/app/api/assistant.py`; optional OpenAI-compatible Chat Completions integration reads key/base/model from the shared `Settings` configuration; a local fallback remains available. | No configured key or successful live provider call was collected. The fallback is rule-based, not an LLM. |
| AI2 | Tool/function calling — **PARTIALLY IMPLEMENTED** | `financial_agent.py` defines six JSON-schema tools, validates tool name/arguments, executes returned tool calls, then asks the model to summarize. `backend/tests/test_financial_agent.py::test_llm_tool_call_loop_uses_scoped_data_and_summarizes` exercises the mocked provider/tool-call loop. | A live model provider call, malformed-provider response handling, and multi-call edge cases remain unverified. |
| AI3 | Financial data retrieval — **COMPLETE AND TESTED** | `backend/app/services/financial_agent.py`; tools query bills, subscriptions, and goals using SQLAlchemy. `backend/tests/test_financial_agent.py` verifies upcoming bill retrieval and subscription/savings summaries. | Add route-level chat test to verify authentication and response serialization with the tools. |
| AI4 | User-specific context — **COMPLETE AND TESTED** | `/ai/chat` passes the authenticated `User`; each tool scopes queries to `user.id`. `test_upcoming_bills_are_user_scoped` seeds another user's bill and asserts it is excluded. | Add a second-user isolation test for each tool family and the full `/ai/chat` endpoint. |
| AI5 | Savings recommendations — **COMPLETE AND TESTED** | `recommend_monthly_savings` derives a monthly pace from target date (or documented 12-month default); `test_subscription_summary_and_savings_progress` asserts a concrete monthly recommendation. | Clarify date/rounding assumptions in user-facing output and test past/near deadlines. |
| AI6 | Input validation and safe actions — **COMPLETE AND TESTED** | `backend/app/schemas/assistant.py`, `financial_agent.py`; bounded tool arguments, allowlisted tool names/arguments, read-only SQL tools. `test_tool_arguments_are_validated` rejects an out-of-range request. | Add chat request boundary tests and live model prompt-injection/tool-output tests. The assistant should remain read-only. |

### 5. Architecture

| # | Requirement and status | Evidence, endpoint(s), and test evidence | Missing work |
|---|---|---|---|
| A1 | Modular/MFE-inspired architecture — **PARTIALLY IMPLEMENTED** | `backend/app/api/`, `backend/app/services/`, and `frontend/src/screens/` split domain concerns; `docs/system-architecture.md` correctly calls the backend a modular monolith and says this is not a true MFE. | No independently built/deployed frontend modules, module federation, or separate domain services. Build these only if the hackathon rubric requires actual MFEs; otherwise present the modular monolith accurately. |
| A2 | BFF pattern — **IMPLEMENTED BUT NOT TESTED** | `backend/app/api/finance.py` aggregates dashboard data at `GET /api/v1/dashboard`; client uses the aggregate endpoint. | No dashboard contract, authorization, or aggregate correctness tests; this is a small endpoint in the monolith, not a standalone BFF service. |
| A3 | Event-driven architecture — **PARTIALLY IMPLEMENTED** | Finance writes stage events in the SQL outbox in the same transaction; `backend/app/events/outbox.py` publishes with retry and stable event IDs; RabbitMQ consumer materializes notifications and Mongo activity. Outbox behavior has unit tests. | No live broker end-to-end delivery test or CDC. |
| A4 | Legacy system integration — **NOT IMPLEMENTED** | `docs/legacy-integration.md` explicitly documents a proposed Java adapter; no adapter/client/connection code found. | Implement a mock contract/fixture or real authenticated adapter if required. Do not describe the current app as connected to a legacy system. |

### 6. Quality and deployment

| # | Requirement and status | Evidence, endpoint(s), and test evidence | Missing work |
|---|---|---|---|
| Q1 | Automated tests — **PARTIALLY IMPLEMENTED** | Backend suite now has **28 passing tests**, including auth route tests, finance/payment route tests, outbox, rate limit and mocked provider/tool-call coverage; `npm.cmd run lint` passes. | No frontend unit/component/E2E tests; live RabbitMQ/Razorpay/LLM external integrations remain untested. |
| Q2 | Security checks — **PARTIALLY IMPLEMENTED** | `.github/workflows/` configures Bandit, `pip-audit`, `npm audit`, Gitleaks, Python compile/tests, and TypeScript lint. Argon2/JWT, hashed reset tokens, configurable CORS, and Redis-backed auth/AI limits with local fallback are implemented; rate-limit unit tests and local Bandit pass. | CI results and dependency/secret scans were not available. Production origins/secrets still need deployment-specific configuration and verification. |
| Q3 | Logging and observability — **PARTIALLY IMPLEMENTED** | `backend/app/main.py` logs method/route/status/duration, emits `X-Request-ID`, counts requests at `/metrics`, and reports `/health`; services have module loggers. | In-memory metrics reset on process restart; no OpenTelemetry traces, centralized log aggregation, alerting, dashboards, or request-ID propagation through async events. |
| Q4 | Error handling — **IMPLEMENTED BUT NOT TESTED** | FastAPI error responses, client `api()` error extraction, screen loading/error/empty states, cache fallback, notification retry handling, and local AI fallback exist in source. | No broad failure-injection or UI tests. Validate database/provider timeouts and ensure errors do not leak sensitive details. |
| Q5 | Docker configuration — **IMPLEMENTED BUT NOT TESTED** | `infrastructure/docker-compose.yml` defines PostgreSQL, MongoDB, Redis, RabbitMQ, and local-only Adminer; all four service connections were confirmed through the app. | Direct Docker CLI inspection was blocked by named-pipe permission, so compose container state/logs were not independently verified. Add health checks and separate development-only sample credentials from deployable configuration. |
| Q6 | CI/CD — **PARTIALLY IMPLEMENTED** | `.github/workflows/` has push/PR CI checks and a manual GHCR image-publishing workflow requiring a public API URL. YAML and the local backend/frontend checks pass. | Workflow execution, GHCR publishing, environment promotion, rollback, and deployment are not verified. |
| Q7 | Deployment/scaling documentation — **PARTIALLY IMPLEMENTED** | `docs/setup-guide.md`, `docs/deployment-strategy.md`, `docs/security-design.md`; local setup is documented and scaling/managed services are described as future architecture. | No actual hosted deployment, Terraform/IaC, backup/restore proof, SLO/runbook, migration rollout plan, or tested horizontal scaling. Keep proposals labeled as future work. |

## Prioritized remaining work

1. **P0 — Razorpay sandbox validation:** supply test credentials and configure a public HTTPS webhook URL; then verify checkout, signature validation, settlement and failure handling end-to-end. The local mock checkout/webhook tests pass, but no provider credentials were available and no real transaction was made.
2. **P0 — Production secret/configuration review:** replace local Compose sample credentials for shared environments, set exact production CORS origins, and supply API, database, Redis, RabbitMQ, OpenAI and Razorpay secrets through a secret manager.
3. **P1 — Finance authorization and CRUD tests:** expand tests to cover cross-user access and validation for every bill, payment, subscription, savings, dashboard, and notification-device route. Existing tests cover key payment ownership/idempotency and savings contribution cases, not every route.
4. **P1 — Live infrastructure integration:** exercise Redis cache hit/expiry/invalidation and RabbitMQ publish-consume/retry/DLQ against running services. Outbox and retry behavior have unit tests, but live broker delivery was not tested.
5. **P1 — External AI verification:** configure a provider test key outside Git and run `POST /ai/chat` against the live LLM, including timeout, malformed-tool-call, and user-isolation cases. The mocked tool-call loop test passes.
6. **P1 — Frontend verification:** add component and browser E2E coverage for auth/reset, dashboard loading/error states, Payments navigation/rendering, forms, mobile navigation, notifications, and real API error responses. TypeScript lint and web export pass, but do not prove interactive browser behavior.
7. **P2 — Delivery channels:** use a test mailbox and physical development builds to verify SMTP and Expo push end-to-end; document credentials/device setup and test retry/invalid-token handling.
8. **P2 — Operational readiness:** add release/deployment automation, centralized logs/tracing/alerts, database backup/restore drills, migration/rollback runbooks, and scaling tests. Docker builds and hosted deployment remain unverified.
9. **P2 — Architecture rubric:** add a fixture-backed legacy adapter or live integration only if needed; implement independently deployable MFEs only if the rubric explicitly expects them. Current architecture documentation accurately says neither is complete.

## Audit boundaries

This report records current source and runtime evidence only. It does not certify security, payment settlement, external provider delivery, production readiness, or browser-level usability. The migration changed financial column types and added payment/outbox schema; it did not delete or reset records. Existing row counts remained 13 users, 54 bills, 21 payments, 52 subscriptions, and 41 goals. Before migration, every stored finance amount had at most two decimal places; the migration converts amounts to cents using `ROUND(value::numeric, 2)`. Raw row fingerprints differ after the intentional float-to-decimal representation change, so they are not presented as identical-value checksums. Docker CLI inspection was unavailable due workspace permissions.
