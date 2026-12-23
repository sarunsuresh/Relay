# Build the React console. Only its public Turnstile site key belongs here.
FROM node:24-bookworm-slim AS console
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ARG TURNSTILE_SITE_ID
RUN VITE_TURNSTILE_SITE_KEY="$TURNSTILE_SITE_ID" npm run build

# Install only the packages needed by the API, scheduler and worker.
FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Node runs Relay's TypeScript directly. Keep build tools out of this stage.
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json server.ts ./
COPY db/ ./db/
COPY middleware/ ./middleware/
COPY migrations/ ./migrations/
COPY queues/ ./queues/
COPY repositories/ ./repositories/
COPY routes/ ./routes/
COPY scheduler/ ./scheduler/
COPY services/ ./services/
COPY workers/ ./workers/
COPY --from=console /build/dist ./frontend/dist

USER node
EXPOSE 3000
# Override with node scheduler/index.ts or node workers/index.ts for background jobs.
CMD ["node", "server.ts"]
