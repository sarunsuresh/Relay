import express, { type RequestHandler } from "express";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { pool } from "../db/pool.ts";
import { requireAuth } from "../middleware/authentication.ts";
import { HttpError } from "../middleware/errorHandler.ts";
import { validate } from "../middleware/validation.ts";

export const account = express.Router();
account.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const profile = z.strictObject({
  name: z.string().trim().min(1).max(100),
  workspace: z.string().trim().min(1).max(60),
  color: z.enum(["ember", "iris", "ocean", "moss"]),
});
const columns =
  "id,name,email,role,created_at AS created, workspace_name AS workspace,avatar_color AS color";
account.get("/profile", async (_req, res) => {
  const { rows } = await pool.query("SELECT " + columns + " FROM users WHERE id=$1", [
    res.locals.userId,
  ]);
  if (!rows[0]) throw new HttpError(404, "Account unavailable");
  res.json(rows[0]);
});
account.post("/profile", validate(profile), async (_req, res) => {
  const { name, workspace, color } = res.locals.body;
  const { rows } = await pool.query(
    "UPDATE users SET name=$2,workspace_name=$3,avatar_color=$4 WHERE id=$1 RETURNING " + columns,
    [res.locals.userId, name, workspace, color],
  );
  if (!rows[0]) throw new HttpError(404, "Account unavailable");
  res.json(rows[0]);
});

// Read the current month plus the last 30 UTC dates, independent of the activity feed limit.
account.get("/insights", async (_req, res) => {
  const { rows } = await pool.query(
    `
 SELECT (e.created_at AT TIME ZONE 'UTC')::date::text AS day,ep.id,ep.name,
 count(*)::int AS total,
 (count(*) FILTER(WHERE d.status='succeeded'))::int AS succeeded,
 (count(*) FILTER(WHERE d.status='failed'))::int AS failed,
 coalesce(sum(a.duration_ms),0)::float8 AS duration, count(a.duration_ms)::int AS measured
 FROM events e JOIN deliveries d ON d.event_id=e.id AND d.user_id=e.user_id
 JOIN endpoints ep ON ep.id=d.endpoint_id AND ep.user_id=d.user_id
 LEFT JOIN delivery_attempts a ON a.delivery_id=d.id AND a.attempt_number=d.attempt_count
 WHERE e.user_id=$1 AND e.created_at >= ((now() AT TIME ZONE 'UTC')::date - 30) AT TIME ZONE 'UTC'
 GROUP BY 1,ep.id,ep.name ORDER BY 1`,
    [res.locals.userId],
  );
  res.json(rows);
});

const fingerprint = (key: string) => createHash("sha256").update(key).digest("hex");
const keyColumns = 'id,name,suffix,created_at AS created,last_used_at AS "lastUsed"';
account.get("/keys", async (_req, res) => {
  const { rows } = await pool.query(
    "SELECT " + keyColumns + " FROM submission_keys WHERE user_id=$1 ORDER BY created_at DESC",
    [res.locals.userId],
  );
  res.json(rows);
});
account.post(
  "/keys",
  validate(z.strictObject({ name: z.string().trim().min(1).max(60) })),
  async (_req, res) => {
    const secret = "rly_" + randomBytes(32).toString("base64url");
    const { rows } = await pool.query(
      "INSERT INTO submission_keys(user_id,name,fingerprint,suffix) VALUES ($1,$2,$3,$4) RETURNING " +
        keyColumns,
      [res.locals.userId, res.locals.body.name, fingerprint(secret), secret.slice(-6)],
    );
    res.status(201).json({ ...rows[0], secret });
  },
);
account.post("/keys/revoke", validate(z.strictObject({ id: z.uuid() })), async (_req, res) => {
  const result = await pool.query("DELETE FROM submission_keys WHERE user_id=$1 AND id=$2", [
    res.locals.userId,
    res.locals.body.id,
  ]);
  if (!result.rowCount) throw new HttpError(404, "Key already removed");
  res.sendStatus(204);
});

// Installed only on POST /webhooks. All account and admin routes still require a session.
export const authorizeSubmission: RequestHandler = async (req, res, next) => {
  const key = req.get("Authorization")?.match(/^Bearer (rly_[\w-]{43})$/)?.[1];
  if (!key || req.method !== "POST" || req.path !== "/") return requireAuth(req, res, next);
  const { rows } = await pool.query(
    "UPDATE submission_keys SET last_used_at=now() WHERE fingerprint=$1 RETURNING user_id",
    [fingerprint(key)],
  );
  if (!rows[0]) throw new HttpError(401, "Invalid submission key");
  res.locals.userId = rows[0].user_id;
  next();
};

account.get(
  "/deliveries/:id",
  validate(z.object({ id: z.uuid() }), "params"),
  async (_req, res) => {
    const { rows } = await pool.query(
      `
 SELECT d.status,a.duration_ms AS ms,a.response_status_code AS code,a.error_message AS error
 FROM deliveries d LEFT JOIN delivery_attempts a ON a.delivery_id=d.id AND a.attempt_number=d.attempt_count
 WHERE d.id=$1 AND d.user_id=$2`,
      [res.locals.params.id, res.locals.userId],
    );
    if (!rows[0]) throw new HttpError(404, "Delivery unavailable");
    res.json(rows[0]);
  },
);

// Keep attempt health separate from event totals. A recovered event can have several failed requests.
account.get("/health", async (_req, res) => {
  const { rows } = await pool.query(
    `
 WITH attempts AS (
  SELECT ep.id,ep.name, date_trunc('minute',a.started_at AT TIME ZONE 'UTC') AS minute,
    a.response_status_code AS code, a.duration_ms, a.status,
    extract(epoch FROM a.started_at - prev.finished_at) AS wait_seconds
  FROM deliveries d JOIN endpoints ep ON ep.id=d.endpoint_id AND ep.user_id=d.user_id
  JOIN delivery_attempts a ON a.delivery_id=d.id
  LEFT JOIN delivery_attempts prev ON prev.delivery_id=d.id AND prev.attempt_number=a.attempt_number-1
  WHERE d.user_id=$1 AND a.started_at>=((now() AT TIME ZONE 'UTC')::date-29) AT TIME ZONE 'UTC'
    AND a.finished_at IS NOT NULL AND a.error_message IS DISTINCT FROM 'Endpoint inactive'
 ), minutes AS (
  SELECT id,name,minute,count(*) AS attempts,
   count(*) FILTER(WHERE status='failed') AS failures,
   count(*) FILTER(WHERE code BETWEEN 400 AND 499) AS client_errors,
   count(*) FILTER(WHERE code>=500) AS server_errors,
   count(*) FILTER(WHERE code IS NULL) AS network_errors,
   bool_and(coalesce(code < 500,false)) AS available,
   count(wait_seconds) AS retries, coalesce(sum(wait_seconds),0) AS delay,
   coalesce(sum(duration_ms),0) AS duration
  FROM attempts GROUP BY id,name,minute
 )
 SELECT id,name,minute::date::text AS day,extract(hour FROM minute)::int AS hour,
  sum(attempts)::int AS attempts,sum(failures)::int AS failures,
  sum(client_errors)::int AS "clientErrors",sum(server_errors)::int AS "serverErrors",
  sum(network_errors)::int AS "networkErrors",
  count(*)::int AS minutes,(count(*) FILTER (WHERE available))::int AS available,
  sum(retries)::int AS retries,sum(delay)::float8 AS delay,sum(duration)::float8 AS duration
 FROM minutes GROUP BY id,name,day,hour ORDER BY day,hour`,
    [res.locals.userId],
  );
  res.json(rows);
});
