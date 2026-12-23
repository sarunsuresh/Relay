import type { PoolClient } from "pg";
import { pool } from "../db/pool.ts";

export async function createPendingDelivery(
  client: PoolClient,
  userId: string,
  eventId: string,
  endpointId: string,
) {
  const { rows } = await client.query<{ id: string }>(
    `
    INSERT INTO deliveries (user_id,event_id,endpoint_id)
    VALUES ($1,$2,$3) RETURNING id`,
    [userId, eventId, endpointId],
  );
  return rows[0].id;
}

export async function findSchedulableDeliveries(
  lookaheadMs: number,
  limit: number,
  cursor?: { due: string; id: string },
) {
  const { rows } = await pool.query<{ id: string; due: string; due_ms: string }>(
    `
    SELECT id, next_attempt_at::text AS due, ceil(extract(epoch FROM next_attempt_at)*1000) AS due_ms
    FROM deliveries WHERE status IN ('pending','retrying')
      AND next_attempt_at <= now() + $1 * interval '1 millisecond'
      AND ($2::timestamptz IS NULL OR (next_attempt_at,id) > ($2,$3::uuid))
    ORDER BY next_attempt_at,id LIMIT $4`,
    [lookaheadMs, cursor?.due, cursor?.id, limit],
  );
  return rows;
}

export async function claimDelivery(client: PoolClient, id: string, worker: string) {
  // Conditional update serializes competing claims and ignores stale stream entries.
  const { rows } = await client.query<{
    event_id: string;
    max_attempts: number;
    retry_enabled: boolean;
    attempt_count: number;
    url: string;
    is_active: boolean;
    payload: unknown;
  }>(
    `
    UPDATE deliveries d SET status='processing', next_attempt_at=NULL,
      attempt_count=d.attempt_count+1, locked_at=now(), locked_by=$2
    FROM events e, endpoints ep
    WHERE d.id=$1 AND d.event_id=e.id AND d.endpoint_id=ep.id
      AND d.status IN ('pending','retrying') AND d.next_attempt_at <= now()
    RETURNING d.event_id, d.max_attempts, ep.retry_enabled, d.attempt_count, ep.url, ep.is_active, e.payload`,
    [id, worker],
  );
  return rows[0];
}

export async function createDeliveryAttempt(client: PoolClient, id: string, attempt: number) {
  await client.query("INSERT INTO delivery_attempts (delivery_id,attempt_number) VALUES ($1,$2)", [
    id,
    attempt,
  ]);
}

type Result = {
  outcome: "succeeded" | "failed";
  status: number | null;
  error: string | null;
  duration: number;
  retrySeconds: number | null;
};

export async function finishDelivery(
  client: PoolClient,
  deliveryId: string,
  attempt: number,
  result: Result,
) {
  const { outcome, status, error, duration } = result;
  const updated = await client.query(
    `UPDATE deliveries SET status=CASE WHEN $4::int IS NULL THEN $1::delivery_status ELSE 'retrying' END,
    completed_at=CASE WHEN $4::int IS NULL THEN now() END,
    next_attempt_at=now()+$4::int * interval '1 second',locked_at=NULL,locked_by=NULL
    WHERE id=$2 AND status='processing' AND attempt_count=$3`,
    [outcome, deliveryId, attempt, result.retrySeconds],
  );
  if (!updated.rowCount) throw new Error("Delivery claim no longer current");
  const finished = await client.query(
    `UPDATE delivery_attempts SET status=$1,response_status_code=$2,
    error_message=$3,duration_ms=$4,finished_at=now() WHERE delivery_id=$5 AND attempt_number=$6`,
    [outcome, status, error, duration, deliveryId, attempt],
  );
  if (!finished.rowCount) throw new Error("Delivery attempt missing");
}
