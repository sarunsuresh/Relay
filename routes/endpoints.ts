import { pool } from "../db/pool.ts";
import { HttpError, methodNotAllowed } from "../middleware/errorHandler.ts";
import express from "express";
import { destinationChoice, endpointAction, validate } from "../middleware/validation.ts";
import { registerEndpoint } from "../services/endpoints.ts";

export const endpoints = express.Router();
endpoints
  .route("/")
  .post(validate(destinationChoice), async (_req, res) => {
    const { name, receiver, url } = res.locals.body;
    const address = receiver ? new URL("/playground/receive/" + receiver, origin).href : url;
    const target = await registerEndpoint(res.locals.userId, { name, url: address });
    if (!target) throw new HttpError(400, "Destination not permitted or unreachable by DNS");
    res.status(201).json({
      endpointId: target.id,
      url: address,
      sandbox: isTestReceiver(address),
      incomingUrl: incomingUrl(target.incoming_token),
    });
  })
  .get(async (_req, res) => {
    const user = res.locals.userId;
    const targets = await pool.query(
      "SELECT id,name,url,created_at AS created,is_active AS active,retry_enabled AS retries,incoming_token FROM endpoints WHERE user_id=$1 ORDER BY created_at DESC",
      [user],
    );
    const entries = await pool.query(
      `
 SELECT e.id,e.origin,d.next_attempt_at AS "nextAttempt",e.event_type AS type,e.payload,e.created_at AS time,d.id AS "deliveryId",d.status,d.attempt_count AS attempts,d.completed_at AS finished,a.response_status_code AS code,a.duration_ms AS ms,a.error_message AS error,
 (SELECT json_agg(json_build_object('number',attempt_number,'started',started_at,'finished',finished_at,
  'code',response_status_code,'ms',duration_ms,'error',error_message,'status',status) ORDER BY attempt_number)
  FROM delivery_attempts WHERE delivery_id=d.id) AS history,
 json_build_object('id',t.id,'name',t.name,'url',t.url) AS target
 FROM events e JOIN deliveries d ON d.event_id=e.id AND d.user_id=e.user_id
 JOIN endpoints t ON t.id=d.endpoint_id AND t.user_id=d.user_id
 LEFT JOIN delivery_attempts a ON a.delivery_id=d.id AND a.attempt_number=d.attempt_count
 WHERE e.user_id=$1 ORDER BY e.created_at DESC LIMIT 50`,
      [user],
    );
    res.set("Cache-Control", "no-store").json({
      targets: targets.rows.map(({ incoming_token, ...target }) => ({
        ...target,
        sandbox: isTestReceiver(target.url),
        incomingUrl: incomingUrl(incoming_token),
      })),
      entries: entries.rows,
    });
  })
  .all(methodNotAllowed("GET, POST"));

const origin = new URL(process.env.RELAY_ORIGIN || "http://127.0.0.1:3000");
if (process.env.NODE_ENV === "production" && origin.protocol !== "https:")
  throw new Error("Set an HTTPS RELAY_ORIGIN");
function isTestReceiver(url: string) {
  return (
    url === "http://127.0.0.1:4000/receive" ||
    ["200", "422", "503"].some(
      (code) => url === new URL("/playground/receive/" + code, origin).href,
    )
  );
}
function incomingUrl(token: string) {
  return new URL("/in/" + token, origin).href;
}

endpoints.post("/manage", validate(endpointAction), async (_req, res) => {
  const { id, action } = res.locals.body;
  const { rows } = await pool.query(
    `
 UPDATE endpoints SET
 incoming_token=CASE WHEN $3='rotate' THEN replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','') ELSE incoming_token END,
 is_active=CASE WHEN $3 IN ('resume','pause') THEN $3='resume' ELSE is_active END,
 retry_enabled=CASE WHEN $3 IN ('enable retries','disable retries') THEN $3='enable retries' ELSE retry_enabled END
 WHERE user_id=$1 AND id=$2 RETURNING incoming_token,is_active,retry_enabled`,
    [res.locals.userId, id, action],
  );
  if (!rows[0]) throw new HttpError(404, "Unknown endpoint");
  res.set("Cache-Control", "no-store").json({
    incomingUrl: incomingUrl(rows[0].incoming_token),
    active: rows[0].is_active,
    retries: rows[0].retry_enabled,
  });
});
