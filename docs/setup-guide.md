# Local setup

## Prerequisites

- Docker Desktop with Compose
- Python 3.12 or newer
- Node.js 22.13 or newer and npm

## Start infrastructure

From the repository root run `docker compose -f infrastructure/docker-compose.yml up -d`. Compose starts PostgreSQL, MongoDB, Redis, RabbitMQ, and a local-only Adminer database browser. Open `http://localhost:8080` to browse PostgreSQL tables. Use system `PostgreSQL`, server `postgres`, database `billpay`, and the local credentials configured in Compose. Use dedicated credentials and non-public ports outside local development.

## Configure and start the API

Create `backend/.env` from `backend/.env.example`, then set a long random `JWT_SECRET_KEY` and the local service URLs. In PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python create_tables.py
alembic upgrade head
uvicorn app.main:app --reload
```

`python create_tables.py` creates only the core tables for a new database and applies all Alembic migrations. On an existing database it advances the migration version without dropping tables or resetting records. Browse OpenAPI at `http://localhost:8000/docs`; health status is at `/health`.

### Run the packaged full app in Docker

Create `backend/.env` from `backend/.env.example` and set a long private `JWT_SECRET_KEY`. To override local service passwords, set `POSTGRES_PASSWORD`, `MONGO_PASSWORD`, and `RABBITMQ_PASSWORD` in a private root `.env` (ignored by Git) and use the same values in `backend/.env`. Set `EXPO_PUBLIC_API_URL=http://127.0.0.1:8000` for a local browser demo. The example credentials are for local development only.

```powershell
docker compose -f infrastructure/docker-compose.yml up -d postgres mongodb redis rabbitmq adminer
docker compose -f infrastructure/docker-compose.yml --profile app run --rm api python create_tables.py
docker compose -f infrastructure/docker-compose.yml --profile app up -d --build api web
```

Open `http://localhost:8081`; the API is at `http://127.0.0.1:8000`. For phone/tablet browser access on the same trusted Wi-Fi network, rebuild the app profile and open `http://<computer-LAN-IP>:8081` on the device. The web client detects that hostname and uses it for API calls. Development CORS accepts private-network origins only while `APP_ENV=development`; production must use explicit `CORS_ORIGINS`. Do not expose these development ports to the public internet.

## Start the Expo client

In a second terminal:

```powershell
cd frontend
npm install
$env:EXPO_PUBLIC_API_URL = "http://127.0.0.1:8000"
npm run web
```

For a physical phone, set `EXPO_PUBLIC_API_URL` to the development computer's LAN address. The default localhost URL is for web/emulator development.

## Load demo users and sample records

From `backend`, run `python seed_demo_data.py`. The script creates ten fictional `.test` accounts and related bills, simulated payments, subscriptions, and savings goals. It only adds records that are missing and never changes or deletes existing users or finance records. Passwords are Argon2-hashed in PostgreSQL. Local credentials are in the gitignored `docs/DEMO_CREDENTIALS.md`; keep that file private and local. Run `python inspect_database.py` to print all five tables with password values masked.

## Optional integrations

- Password reset links are returned directly by the API only when `APP_ENV=development` (for local use). For deployment, set `APP_ENV=production` and configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, and `FRONTEND_URL`; reset links expire after 30 minutes and work once.

- Set `OPENAI_API_KEY`, and optionally `OPENAI_BASE_URL` (API root, such as `https://api.openai.com/v1`) / `OPENAI_MODEL`, for provider-backed tool calling. Without it, the read-only local assistant fallback works.
- Set `PAYMENT_PROVIDER=mock` to explicitly simulate success. For Razorpay test mode, set `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; configure the provider callback URL as `https://<api-host>/payments/webhooks/razorpay`. Payment settlement is webhook verified; test the entire provider flow before live mode.
- MongoDB history and Redis cache are best-effort. API requests continue if either is unavailable. Finance writes persist RabbitMQ events in a PostgreSQL transactional outbox; `/health` reports broker connectivity. The transport is application-level events, not database-log CDC.

## Checks

Run backend tests with `cd backend; python -m pytest`. Run the TypeScript check and web build with `cd frontend; npm run lint; npm run build`. CI also builds both container images and runs dependency/secret scanning.
