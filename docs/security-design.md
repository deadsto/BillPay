# Security design

Passwords are hashed using `pwdlib` recommended Argon2 hashing. JWTs are signed from environment configuration; protected routes resolve an active user on each request. Finance queries include that user ID. Request bodies use Pydantic validation, payment creation requires an idempotency key, and provider secrets are read from `Settings`/environment configuration. Auth and AI routes have fixed-window request limits using Redis with a process-local fallback. The assistant has read-only tools and does not process payments.

Password reset tokens are random, stored only as SHA-256 hashes, expire after 30 minutes, and are deleted after use. Reset requests use a generic response to avoid confirming whether an email is registered. Local development can return the reset URL from the API when `APP_ENV=development`; production must use configured SMTP delivery and must not enable development mode.

Native app builds store tokens using Expo SecureStore (iOS Keychain / Android Keystore). The web app uses browser-backed storage, so production web deployment still needs a strict Content Security Policy and XSS prevention; an HttpOnly cookie BFF would further reduce token exposure.

Before public deployment: replace sample compose credentials, use TLS and managed secret storage, restrict `CORS_ORIGINS` to deployed origins, rotate JWT keys, use least-privilege database accounts, configure a public Razorpay webhook endpoint/secret, and test it in provider test mode. Compose binds development ports to loopback; it is not an internet-facing production deployment. GitHub Actions runs Gitleaks, Bandit, pip-audit, and npm audit; it also tests, typechecks, builds the web bundle, and builds container images. Scanner results depend on workflow execution.
