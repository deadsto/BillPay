# Legacy Java API integration

The application currently has no Java adapter or live legacy connection. Proposed integration: put an adapter behind the API gateway, authenticate service-to-service calls with OAuth client credentials or mTLS, authorize per operation, translate legacy DTOs into versioned BillPay contracts, and enforce short timeouts, bounded retries with backoff, circuit breaking, and correlation IDs. Send long-running reconciliation/notification work through RabbitMQ; do not put credentials or full financial payloads in logs.

```mermaid
flowchart LR
  Legacy[On-prem Java API] <-->|mTLS REST| Gateway[API gateway]
  Gateway <--> Adapter[Legacy adapter / DTO mapping]
  Adapter <--> API[BillPay FastAPI]
  Adapter -. async work .-> MQ[(RabbitMQ)]
  API --> Obs[Logs, metrics, tracing]
  Adapter --> Obs
```

For a demonstration, mock this boundary with a small adapter contract and fixture responses; do not present it as a connected production system.
