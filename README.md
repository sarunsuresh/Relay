# Relay

**Receive JSON webhooks, forward them to your service, and see what happened to every delivery.**

Give Relay your service URL, then paste the incoming URL it generates into your sender’s webhook settings. Relay saves each event in PostgreSQL before replying `202 Accepted`. A background worker forwards the JSON and records the HTTP status, duration, and any error.

[Try the console](#try-the-console) · [Screenshots](#screenshots) · [Run locally](#run-locally) · [Architecture](#architecture) · [Limitations](#limitations)

![Relay overview with a week of delivery volume, success rate, latency, and recent events](docs/screenshots/overview.png)

## Try the console

With **Node.js 24** and npm installed, run the sample workspace from a fresh clone.

```sh
git clone https://github.com/sarunsuresh/Relay.git
cd Relay
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open [the sample workspace](http://127.0.0.1:5173/preview). No account, database, or Redis instance is needed to explore the sample records. Open **Deliveries**, select a failed row, and compare the time spent waiting for a retry with the time the destination took to respond.

The Playground’s HTTP receiver and live deliveries require the [local backend](#run-locally).

## Screenshots

These screenshots use Relay’s sample workspace. Select an image to see it at full size.

| Register a destination | Test a payload |
| --- | --- |
| [![Endpoints showing the service URL beside its private incoming URL](docs/screenshots/endpoints.png)](docs/screenshots/endpoints.png) | [![Playground showing an order event and its HTTP 200 echo response](docs/screenshots/playground.png)](docs/screenshots/playground.png) |
| Each destination gets a private incoming URL. Rotate it or pause delivery from the endpoint panel. | Choose a sample payload and simulate a 200, 422, or 503 response. |

| Investigate a failure | Find patterns |
| --- | --- |
| [![Three HTTP 503 attempts with retry waits and the original customer event](docs/screenshots/delivery.png)](docs/screenshots/delivery.png) | [![Hourly failure heatmap, status breakdown, observed uptime, response times, and retry waits](docs/screenshots/health.png)](docs/screenshots/health.png) |
| One event, three failed attempts. The timeline shows the response and wait for each attempt. | The heatmap counts failed attempts even if a later retry succeeds. Uptime is estimated from traffic. Quiet periods are unobserved. |

## Run locally

You’ll need Node.js 24, npm, and Docker with Compose. Run the commands below from the repository root.

### 1. Install dependencies and configure the environment

```sh
npm ci
npm --prefix frontend ci
cp -n .env.example .env
```

Open `.env` and set `POSTGRES_PASSWORD` and `JWT_SECRET` to **different random values**. Run this command twice to generate them.

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

For local signup without SMTP, set `LOCAL_SIGNUP_PREVIEW=true` and leave `SMTP_URL` empty. Start the API in development mode as shown below. The verification code appears on screen, and `@relay.io` addresses skip the code in this mode. Use this only on a private development machine. The local Turnstile test widget still needs internet access.

### 2. Start PostgreSQL and Redis

```sh
docker compose up -d --wait
npm run db:migrate
npm run db:verify
```

Compose starts PostgreSQL 17 and Redis 7.4. The application processes run separately.

### 3. Start the application

Run each command in its own terminal. If the frontend is already running, keep it open.

| Process | Command | Role |
| --- | --- | --- |
| API | `NODE_ENV=development npm start` | Accepts incoming webhooks and serves the API on port 3000 |
| Scheduler | `npm run scheduler` | Schedules upcoming deliveries and dispatches due jobs |
| Worker | `npm run worker` | Sends HTTP requests and records outcomes |
| Console | `npm --prefix frontend run dev` | Serves the React UI on port 5173 and proxies API requests |

[Register a local account](http://127.0.0.1:5173/register). Check [API health](http://127.0.0.1:3000/healthz) if the console cannot connect.

### 4. Send a webhook through the queue

1. Open **Playground → Test receivers** and create a **200** receiver. This lets you test the complete pipeline without a separate service.
2. Open **Setup & response** for that receiver. Replace the entire URL in the command below with the incoming URL from that panel.
3. Open **Events** to inspect the payload and **Deliveries** to see the worker’s result.

```sh
curl -i 'http://127.0.0.1:3000/in/REPLACE_WITH_YOUR_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"type":"order.created","orderId":721}'
```

Relay replies to the sender after the database transaction commits.

```http
HTTP/1.1 202 Accepted
Content-Type: application/json; charset=utf-8

{"accepted":true}
```

The destination receives a separate POST with the JSON payload and an `X-Relay-Event-Id` header. A 2xx response marks the delivery successful. To reproduce the failure timeline above, create a **503** receiver, enable retries in its setup panel, then send a webhook to its incoming URL.

For your own service, open **Endpoints → New endpoint** and register its HTTPS URL. An external sender needs a public HTTPS incoming URL. A loopback URL only works locally.

## Architecture

```mermaid
flowchart LR
    Sender -->|JSON POST| API[Express API]
    API -->|Event and delivery| DB[(PostgreSQL)]
    API -->|202 after commit| Sender
    DB -->|Upcoming jobs| Scheduler
    Scheduler --> Z[(Redis sorted set)]
    Z -->|Due IDs| Dispatcher
    Dispatcher --> S[(Redis Stream)]
    S -->|Consumer group| Worker
    Worker -->|HTTP POST| Destination
    Worker -->|Attempt and next due time| DB
```

The API, scheduler, and workers run as separate Node.js processes. The console uses React, TypeScript, Vite, and TanStack Query.

| Stage | How it works |
| --- | --- |
| [Ingestion](routes/incoming.ts) | The incoming URL identifies one active endpoint. Relay writes the event and pending delivery in the same transaction. |
| [Scheduling](scheduler/scheduler.ts) | Every five seconds by default, the scheduler looks 60 seconds ahead and adds delivery IDs to a sorted set scored by due time. |
| [Dispatch](queues/scheduled.ts) | A second loop in the scheduler process runs every second. A Lua script moves due IDs into a Redis Stream and tracks queued IDs in a Set so the next poll can skip them. |
| [Execution](workers/index.ts) | Workers share a consumer group. Each claims a delivery in PostgreSQL, sends the request without holding a database connection, records the result, then acknowledges the stream entry. |
| [Retries](services/retry.ts) | Opted-in endpoints retry explicit 5xx responses after 10 seconds and then 30 seconds, with at most three total attempts. Network timeouts and 4xx responses do not trigger automatic retries. |

Run another `npm run worker` process to see how the consumer group distributes new messages.

## Docker image

The [Dockerfile](Dockerfile) builds the frontend and packages it alongside the API, scheduler, worker, and migrations. The same image supports all three processes.

```sh
docker build -t relay:local .
```

For production sign-in, pass the **public** Turnstile site key at build time with `--build-arg TURNSTILE_SITE_ID=your_public_site_key`. Supply secrets at runtime. See [the environment template](.env.example) for database, Redis, authentication, and mail settings.

| Job | Container command |
| --- | --- |
| Migrations, once before startup | `npm run db:migrate` |
| API and built frontend | `node server.ts` (default) |
| Scheduler and dispatcher | `node scheduler/index.ts` |
| Worker | `node workers/index.ts` |

Set `RELAY_ORIGIN` to the public HTTPS origin and use addresses reachable from the containers for `DB_HOST` and `REDIS_URL`. The production API serves the built console on `PORT` (default 3000). Configure real Turnstile credentials, and `TURNSTILE_HOSTNAME` for registration.

For signup emails on Railway, set `RESEND_API_KEY` and `EMAIL_FROM` on the backend. Use `Relay <onboarding@resend.dev>` to test with your own Resend account email. Verify a sending domain before opening registration to others. When `RESEND_API_KEY` is unset, Relay uses `SMTP_URL` and `SMTP_FROM` instead.

## Development checks

```sh
npm run typecheck
npm --prefix frontend run build
node --test tests/*.test.ts
npm run db:verify
```

The schema check needs a migrated database and rolls back its test records. Stop the application processes with Ctrl+C and run `docker compose down` to stop the local database services.

## Limitations

Relay is a learning project. Use sample data while evaluating it.

- **Sender identity.** Anyone with an incoming URL can trigger deliveries. Keep it private and rotate it if exposed. Relay accepts JSON up to 100 KB. It does not verify sender signatures or preserve the original signed bytes.
- **Recovery.** A worker crash can leave an unacknowledged message pending. Automatic reclamation and recovery of stale database claims are still open work.
- **Duplicate side effects.** Only enable retries for destinations that can safely handle repeated requests. Use the event ID to recognize retries. Resending from the Playground creates a new event ID.
- **Billing.** Plan comparisons are illustrative. Relay does not collect payments or enforce paid quotas.

### Google sign-in

Create a Web application client in [Google Auth Platform](https://console.cloud.google.com/auth/clients).
Add the exact frontend origin under Authorized JavaScript origins, including the scheme and any port.
For local development use `http://localhost:5173` and open the app at that address.
Set `GOOGLE_CLIENT_ID` on the API, apply `npm run db:migrate`, and restart the API.
The Google popup needs no client secret or redirect URL. The button stays hidden without the client ID.

New Gmail and Google Workspace accounts can sign up without a Relay email code.
Existing password accounts keep their original login. Relay identifies returning Google users
by Google's subject ID and never links accounts automatically by email.
Run `node --test tests/google.test.mjs` to check token validation with local test keys.
