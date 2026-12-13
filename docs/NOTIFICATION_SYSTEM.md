# BillPay notification system

## Current architecture

- PostgreSQL is the durable source of notification records. Each row is owned by one `user_id`, carries a category and notification type, and stores read state, timestamps, and an optional related record id.
- `uq_notifications_user_dedupe` makes scheduled reminders and savings milestones idempotent. The read indexes support per-account paging and unread counts.
- Per-user settings live in `notification_preferences`. Category switches are enforced when notification records are created. Defaults enable in-app categories and leave email and push disabled.
- `notification_deliveries` is an idempotent channel outbox. SMTP and Expo delivery are retried with bounded exponential backoff (five attempts); providers without configuration leave deliveries blocked and retry after one hour. SMTP content includes both escaped HTML and plain text.
- Expo push tokens are SHA-256 keyed for lookup and Fernet-encrypted at rest. The API never returns the token. Multiple devices per account are supported; push taps route to the relevant BillPay feature section.
- FastAPI exposes authenticated, user-scoped endpoints. Notifications return at most 100 rows per request; use `limit` and `offset` for pagination.
- The existing RabbitMQ durable event queue is consumed by the existing consumer. Payment, savings progress, and subscription create/status events are materialized as PostgreSQL notifications. Existing MongoDB event activity logging remains in place. The consumer acknowledges only after processing; failures go through the existing retry queue and then the dead-letter queue.
- An asyncio scheduler starts with FastAPI and scans on `NOTIFICATION_SCAN_INTERVAL_SECONDS` (default 300 seconds, minimum 30). PostgreSQL transaction advisory locking ensures only one scheduler instance performs a scan at a time. Unique dedupe keys protect against restarts and repeated scans.
- Bill due reminders are evaluated in the user preference timezone at 7, 3, and 1 day before due, on the due date, and once after the bill becomes overdue. Paid bills are excluded. Active subscription renewals are reminded 3 days before, 1 day before, and on the renewal date. The subscription email includes the user greeting, service name, renewal date, amount, billing cycle, and clarifies that any automatic charge depends on the service's own autopay settings; BillPay does not initiate subscription autopay. Savings goal deadline reminders use the bill lead times, and goal progress emits 25%, 50%, 75%, and 100% milestone records.
- The React Native/Web notification page supports category and unread filters, search, mark read, mark all read, deletion, loading/empty states, and navigation to the relevant feature section. The app navigation shows the unread count and polls once per minute; the open notification page refreshes its list on that poll. Account settings store category and channel preferences.

## Database migration

Apply migrations from the backend directory. This adds the new tables and indexes without dropping or resetting existing data:

```powershell
cd C:\Projects\Billpay\backend
alembic upgrade head
```

Do not use `docker compose down -v`; it removes database volumes. The API requires the migration before the notification endpoints can serve requests.

## API

All endpoints require the existing Bearer access token and only return or change the authenticated user’s records.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/notifications?category=bill&unread_only=true&limit=50&offset=0` | Paginated notification list |
| GET | `/notifications/unread-count` | Current user’s unread count |
| PATCH | `/notifications/{id}/read` | Mark one notification read |
| PATCH | `/notifications/read-all` | Mark all current-user notifications read |
| DELETE | `/notifications/{id}` | Delete one current-user notification |
| GET | `/notification-preferences` | Read preferences |
| PUT | `/notification-preferences` | Replace preferences |
| POST | `/push-devices` | Register an Expo token for the authenticated user (requires server push configuration) |
| DELETE | `/push-devices/{token_hash}` | Unregister one of the authenticated user’s devices |

Valid categories are `bill`, `payment`, `subscription`, and `savings`. The older `/api/v1/notifications` endpoint remains available for compatibility; the frontend uses the durable `/notifications` API.

## RabbitMQ events

The existing `billpay.events` durable queue remains bound to `billpay.events`. Its retry queue waits five seconds before redelivery, retries up to three times, then routes to `billpay.events.dead`. Supported events currently create payment status alerts, savings milestone alerts, duplicate subscription warnings, and subscription status alerts. Notifications use unique keys so redelivery does not create duplicates. No events are emitted for notification reads.

Payment alerts reflect the payment row’s current backend status. Mock payments use a `SIM-` transaction reference and the message explicitly labels them as simulated. Pending/manual payments are never described as successful. A verified failure/status callback is not present in the current BillPay payment integration, so no provider-confirmed failure flow is claimed.

## Scheduler and timing

Set `NOTIFICATION_SCAN_INTERVAL_SECONDS` in `backend/.env` to tune the scan frequency. It controls when the scan notices a lead-time boundary, so allow up to one interval of delay. The scheduler uses each account’s IANA `timezone` preference (default `UTC`). Invalid timezone values safely fall back to UTC. Logs use the `billpay.request` and `billpay.notifications` loggers.

The scheduler is part of the FastAPI process. Keep at least one API process alive for scheduled alerts. PostgreSQL advisory locks and unique constraints protect multi-worker and restart execution.

## Email

Email sends only when the user enables `email_enabled` and the administrator configures SMTP. The outbox retries failed sends up to five times and stores status/error class, not message contents. Templates include a professional HTML message and plain-text fallback. The provider must be explicitly configured before the API accepts the preference.

For Gmail SMTP, set these in `backend/.env` (never commit credentials):

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=your-address@gmail.com
SMTP_PASSWORD=your-google-app-password
SMTP_FROM_EMAIL=your-address@gmail.com
```

For Gmail, Google requires 2-Step Verification to create an App Password. Use that app-specific password here, never your normal Gmail password. Google recommends using "Sign in with Google" where available and using App Passwords only when needed; this BillPay SMTP integration uses SMTP credentials. See [Google's App Password instructions](https://support.google.com/accounts/answer/185833).

Port 465 uses implicit TLS; other configured ports use STARTTLS. After saving the SMTP values, restart the backend, sign in to BillPay, and enable **Email notifications** under **Profile & settings**. Category preferences (bill reminders, payment updates, subscription alerts, and savings milestones) decide which emails are created. One manually requested test email was accepted by Gmail SMTP earlier; scheduled reminder delivery has not been verified end to end.

Bill reminders are created 7, 3, and 1 day before the due date, on the due date, and once after becoming overdue. Active subscription renewal reminders are created 3 days before, 1 day before, and on the renewal date. Subscription emails include the user's name and explain that BillPay does not initiate subscription autopay; a service may charge automatically only if autopay is enabled with that service. Email delivery requires both the user's email notifications and subscription alerts preferences to be enabled. Payment notifications cover the payment status recorded by BillPay; the default manual payment mode remains pending and does not claim money was transferred. A verified Razorpay webhook is required for provider-confirmed success/failure. Savings goal deadline and progress milestones also create notifications. The scheduler scans every five minutes by default, so a reminder may arrive up to one scan interval after its scheduled time.

## Expo push

The native client requests permission when the user enables push, obtains an Expo push token, registers it with the authenticated API, updates tokens when Expo reports rotation, and routes notification taps by category. The backend encrypts registered tokens and sends queued notifications through the Expo Push Service. A ticket reporting `DeviceNotRegistered` causes the token to be removed. The `push_enabled` preference is accepted only when push is configured on the backend.

Configure the backend with an Expo access token (optional for projects that require it), push enablement, and an independent Fernet key:

```dotenv
EXPO_PUSH_ENABLED=true
PUSH_TOKEN_ENCRYPTION_KEY=<Fernet key generated for this environment>
# Optional, if Expo project access-token security is enabled
EXPO_ACCESS_TOKEN=<Expo access token>
```

Generate a Fernet key with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Keep the same key across restarts and backups; rotating it requires re-encrypting stored tokens. Set `EXPO_PUBLIC_EAS_PROJECT_ID` in the frontend build environment to the EAS project ID. Configure Android FCM and iOS APNs credentials in the EAS project, then create a development or production build. Remote push is unavailable in Expo Go on Android SDK 53 and later; use a development build. Expo documents its SDK 58 Notifications API and device-build requirements at [Expo Notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) and [push notification setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).

The project has no EAS project ID or device credentials configured in this workspace. The client/backend code compiles, but push delivery has **not been tested on an iOS or Android device**. Expo receipts are not polled after accepted tickets, so later provider-side delivery failures are not currently reconciled.

## Run and verify

Start existing infrastructure and the API using the project’s normal setup. Apply the migration first. Then run:

```powershell
cd C:\Projects\Billpay\backend
python -m pytest -q
```

Frontend static checks/build:

```powershell
cd C:\Projects\Billpay\frontend
npm.cmd run typecheck
$env:__UNSAFE_EXPO_HOME_DIRECTORY = Join-Path (Get-Location) '.expo-home'
$env:EXPO_OFFLINE = '1'
npm.cmd run build
```

Verification in the current environment:

- `python -m pytest -q`: 15 tests passed, including scheduler idempotency, paid-bill suppression, preference gating and validation, API user isolation/read/delete, encrypted device registration, email template fallback/retry behavior, subscription spend/duplicate alerts, and savings milestone de-duplication.
- Alembic migration was applied to the configured PostgreSQL database; the `notifications`, `notification_preferences`, `notification_deliveries`, and `push_devices` tables exist and Alembic is at `20261212_merge_notify`.
- PostgreSQL, MongoDB, Redis, and RabbitMQ connections succeeded. RabbitMQ channel creation succeeded.
- Frontend `npm run typecheck` and Expo web export passed.
- Python syntax compilation passed.
- SMTP was tested with a fake mail server only; no email was sent to a real address.
- Expo push was tested with a mocked Expo response and encrypted token storage; no physical iOS/Android delivery was tested. Configure the EAS project and platform credentials before claiming device delivery works.

The RabbitMQ broker connection was verified, but an event was not sent through the live queue against a disposable account. Multi-process scheduler contention and real SMTP/Expo delivery also remain environment-level checks.
