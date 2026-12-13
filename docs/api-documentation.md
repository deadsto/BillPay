# API reference

Protected endpoints require `Authorization: Bearer <access_token>`. Amounts are positive numeric values. All times use ISO 8601.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Bills | `POST/GET /bills/`, `GET/PUT/DELETE /bills/{bill_id}`. List filters: `payment_status=paid\|unpaid\|overdue\|upcoming`, `category`. Upcoming means next 30 days. |
| Payments | `POST/GET /payments/`, `GET /payments/{payment_id}`, `GET /payments/history`, `GET /payments/summary`; signed provider callback `POST /payments/webhooks/razorpay` |
| Subscriptions | `POST/GET /subscriptions/`, `GET/PUT/DELETE /subscriptions/{subscription_id}`. Collection response includes monthly/yearly estimate and duplicate-name review IDs. |
| Goals | `POST/GET /savings-goals/`, `GET/PUT/DELETE /savings-goals/{goal_id}`. Detail includes remaining amount, completion, and monthly contribution estimate. |
| BFF | `GET /api/v1/dashboard`, `/api/v1/dashboard/summary`, `/api/v1/notifications` |
| Assistant | `POST /ai/chat` with `{ "message": "What bills are due?" }` |
| Operations | `GET /`, `GET /health`, `/docs` |

## Simulated payment flow

```mermaid
sequenceDiagram
  participant C as Expo client
  participant A as FastAPI
  participant DB as PostgreSQL
  participant MQ as RabbitMQ
  participant M as MongoDB activity
  C->>A: POST /payments/ with bill ID + idempotency key
  A->>DB: Verify bill belongs to user and amount matches
  A->>DB: Create pending transaction (or explicit SIM mock success)
  Note over DB: Bill remains unpaid while payment is pending
  A-->>C: Status and transaction ID
  A-.->MQ: payment_completed only for mock success
  MQ-.->M: Consumer records payment activity
  Note over DB: Explicit mock success marks the bill paid; no money moves
```

Payments remain pending in `manual` mode. Set `PAYMENT_PROVIDER=mock` only for a clearly simulated demo; the transaction identifier is prefixed `SIM-`. For Razorpay hosted links, configure `PAYMENT_PROVIDER=razorpay`, test/live key ID and secret, and a webhook secret. The API returns `checkout_url`; only a signature-verified `payment_link.paid` webhook with the expected amount and currency marks the payment and bill successful. Configure the webhook at `/payments/webhooks/razorpay`. Never use live credentials until test-mode checkout and webhook handling pass.
