# BillPay

BillPay is a personal finance demo for tracking bills, payments, subscriptions, savings goals, and asking a read-only AI assistant about account data.

## Run locally

1. Start services: `docker compose -f infrastructure/docker-compose.yml up -d`
2. Configure `backend/.env` using `backend/.env.example`, install backend requirements, create tables, and run `uvicorn app.main:app --reload`.
3. In `frontend`, run `npm install`, set `EXPO_PUBLIC_API_URL=http://127.0.0.1:8000`, then `npm run web`.

Full instructions, endpoint contracts, architecture and known demo boundaries are in [docs/setup-guide.md](docs/setup-guide.md) and the other documents in `docs/`.

To run the packaged web/API stack, configure the private `.env` files and use the Compose `app` profile described in `docs/setup-guide.md`. Do not expose the local Compose ports or use the sample credentials on a public server.
