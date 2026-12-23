import { join } from "node:path";
import { account, authorizeSubmission } from "./routes/account.ts";
import { playground } from "./routes/playground.ts";
import { incoming } from "./routes/incoming.ts";
import express from "express";
import { pool } from "./db/pool.ts";
import { requireAuth } from "./middleware/authentication.ts";
import { requireAdmin } from "./middleware/authorization.ts";
import { assignRequestId, logger } from "./middleware/logger.ts";
import { notFound, handleError } from "./middleware/errorHandler.ts";
import { admin } from "./routes/admin.ts";
import { auth } from "./routes/auth.ts";
import { endpoints } from "./routes/endpoints.ts";
import { webhooks } from "./routes/webhooks.ts";

const app = express();
const json = express.json({ limit: "100kb" });

app.use(assignRequestId, logger);
app.use("/in", incoming);
app.use("/auth", auth);
app.use("/admin", requireAuth, requireAdmin, admin);
app.use("/endpoints", requireAuth, json, endpoints);
app.use("/account", requireAuth, json, account);
app.use("/playground", playground);
app.use("/webhooks", authorizeSubmission, json, webhooks);
app.get("/healthz", (_req, res) => res.json({ ok: true }));

if (process.env.NODE_ENV === "production") {
  const dist = join(import.meta.dirname, "frontend", "dist");
  app.use(express.static(dist));
  // Support direct links to React pages without swallowing API errors.
  app.get(["/docs", "/login", "/register", "/console{/*path}", "/preview{/*path}"], (_req, res) => {
    res.sendFile(join(dist, "index.html"));
  });
}
app.use(notFound);
app.use(handleError);

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";
const server = app.listen(port, host, () => console.log(`Relay listening at http://${host}:${port}`));
function shutdown() {
  server.close(() => void pool.end());
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
