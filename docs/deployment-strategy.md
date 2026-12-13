# Deployment and scaling strategy

For local demo, Docker Compose supplies PostgreSQL, MongoDB, Redis, RabbitMQ and Adminer. A Compose `app` profile builds the API and Expo web export; apply Alembic migrations once before starting the API. `backend/Dockerfile` runs FastAPI as a non-root user and `frontend/Dockerfile` serves the static Expo export with Nginx. CI builds both images. The manual `Publish BillPay images` workflow publishes them to GHCR when you supply a public HTTPS API URL.

No cloud provider, DNS name, TLS certificate, production secret store, or deployment credentials are configured. The workflow publishes images but does not deploy them to a hosting platform. A production deployment still needs a selected target, managed PostgreSQL/Redis/RabbitMQ, secret injection, TLS, network policy, a migration job, backups and rollback procedures. Do not expose the loopback-bound development Compose ports directly to the internet.

```mermaid
flowchart TB
  Users[Web and mobile users] --> Edge[CDN / TLS load balancer]
  Edge --> API1[FastAPI replicas]
  Edge --> API2[FastAPI replicas]
  API1 --> PG[(Managed PostgreSQL primary + backups)]
  API2 --> PG
  API1 --> Redis[(Redis cluster)]
  API2 --> Redis
  API1 --> MQ[(RabbitMQ cluster)]
  API2 --> MQ
  API1 -. optional .-> Mongo[(MongoDB)]
```

Scale API replicas horizontally, cap SQLAlchemy pool sizes to the database connection budget, queue slow notification work, and protect peak traffic with CDN/static delivery and Redis. The outbox supports concurrent dispatchers through row locks; notification and migration contention still need a multi-replica load test. High availability and multi-region failover require managed database replication, tested recovery objectives, regional secrets/network controls, and conflict-aware write policy; they are architecture proposals, not part of this demo.
