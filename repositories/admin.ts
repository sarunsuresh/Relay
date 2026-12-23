import { pool } from "../db/pool.ts";

type Page = { limit: number; offset: number };
type DateRange = { from?: string; to?: string };

const userFields = "id, name, email, role, created_at, updated_at";

export async function users({ limit, offset }: Page) {
  const result = await pool.query(`SELECT ${userFields} FROM users ORDER BY created_at DESC,id LIMIT $1 OFFSET $2`,
    [limit, offset]);
  return result.rows;
}

export async function user(id: string) {
  const { rows } = await pool.query(`SELECT ${userFields} FROM users WHERE id=$1`, [id]);
  return rows[0];
}

export async function overview(userId?: string) {
  const { rows: [stats] } = await pool.query(`
    SELECT (SELECT count(*)::int FROM users WHERE $1::uuid IS NULL OR id=$1) AS users,
      (SELECT count(*)::int FROM endpoints WHERE $1 IS NULL OR user_id=$1) AS endpoints,
      (SELECT count(*)::int FROM events WHERE $1 IS NULL OR user_id=$1) AS events,
      (SELECT round(avg(a.duration_ms),2)::float FROM delivery_attempts a
        JOIN deliveries d ON d.id=a.delivery_id WHERE $1 IS NULL OR d.user_id=$1) AS avg_attempt_ms,
      count(*)::int AS deliveries,
      count(*) FILTER (WHERE status='succeeded')::int AS succeeded,
      count(*) FILTER (WHERE status='failed')::int AS failed,
      count(*) FILTER (WHERE status='pending')::int AS pending,
      count(*) FILTER (WHERE status='processing')::int AS processing,
      count(*) FILTER (WHERE status='retrying')::int AS retrying,
      round(100.0 * count(*) FILTER (WHERE status='succeeded') /
        nullif(count(*) FILTER (WHERE status IN ('succeeded','failed')),0),2)::float AS success_pct
    FROM deliveries WHERE $1 IS NULL OR user_id=$1`, [userId]);
  return stats;
}

// Project metadata only. Payloads and destination URLs may contain secrets.
const lists = {
  endpoints: "SELECT id,name,is_active,created_at FROM endpoints WHERE user_id=$1 ORDER BY created_at DESC,id",
  events: "SELECT id,event_type,created_at FROM events WHERE user_id=$1 ORDER BY created_at DESC,id",
  attempts: `SELECT id,attempt_number,status,response_status_code,duration_ms,started_at,finished_at
    FROM delivery_attempts WHERE delivery_id=$1 ORDER BY attempt_number`,
};

export async function list(resource: keyof typeof lists, id: string, { limit, offset }: Page) {
  const result = await pool.query(lists[resource] + " LIMIT $2 OFFSET $3", [id, limit, offset]);
  return result.rows;
}

export async function deliveries(userId: string | undefined, filters: Page & DateRange & { status?: string }) {
  const { limit, offset, status, from, to } = filters;
  const result = await pool.query(`SELECT id,user_id,event_id,endpoint_id,status,attempt_count,created_at,completed_at
    FROM deliveries WHERE ($1::uuid IS NULL OR user_id=$1)
      AND ($2::delivery_status IS NULL OR status=$2)
      AND ($3::timestamptz IS NULL OR created_at >= $3)
      AND ($4::timestamptz IS NULL OR created_at < $4)
    ORDER BY created_at DESC,id LIMIT $5 OFFSET $6`,
    [userId, status, from, to, limit, offset]);
  return result.rows;
}

export async function analytics({ from, to }: DateRange) {
  const result = await pool.query(`
    SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,
      count(*)::int AS deliveries, count(*) FILTER (WHERE status='succeeded')::int AS succeeded,
      count(*) FILTER (WHERE status='failed')::int AS failed
    FROM deliveries WHERE created_at >= coalesce($1::timestamptz, coalesce($2,now()) - interval '30 days')
      AND created_at < coalesce($2::timestamptz,now())
    GROUP BY day ORDER BY day`, [from, to]);
  return result.rows;
}
