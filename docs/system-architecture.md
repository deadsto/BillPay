# BillPay system architecture

BillPay is a modular monolith for the demo: an Expo React Native/Web client calls the FastAPI API. PostgreSQL is the source of truth for financial records. MongoDB stores assistant conversations and processed financial activity. Redis caches a user-specific dashboard for 60 seconds. RabbitMQ carries durable application-level events to a MongoDB activity consumer.

```mermaid
flowchart LR
  Client[Expo web and mobile] --> API[FastAPI modular API / BFF]
  API --> PG[(PostgreSQL: users and finance)]
  API -. history .-> Mongo[(MongoDB: AI conversations)]
  API -. dashboard cache .-> Redis[(Redis)]
  API -. durable app events .-> MQ[(RabbitMQ)]
  API --> LLM[Optional OpenAI compatible chat API]
```

The API modules are authentication, finance, and AI. Dashboard aggregation is implemented in FastAPI as `/api/v1/dashboard`; this is a BFF endpoint, not a separate deployment or a true micro frontend system. Frontend domain modules are kept in one Expo app to keep the demo simple.

## Authentication flow

```mermaid
sequenceDiagram
  participant U as User
  participant C as Expo client
  participant A as FastAPI
  participant D as PostgreSQL
  U->>C: Register or log in
  C->>A: POST /auth/register or /auth/login
  A->>D: Verify or persist password hash
  A-->>C: JWT bearer token
  C->>A: Protected request + bearer token
  A->>D: Resolve active user
  A-->>C: User-scoped response
```
