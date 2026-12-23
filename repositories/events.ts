import type { PoolClient } from "pg";

export async function createEvent(
  client: PoolClient,
  userId: string,
  eventType: string,
  payload: unknown,
  origin: "api" | "webhook" | "playground",
) {
  const { rows } = await client.query<{ id: string }>(
    "INSERT INTO events (user_id,event_type,payload,origin) VALUES ($1,$2,$3,$4) RETURNING id",
    [userId, eventType, JSON.stringify(payload), origin],
  );
  return rows[0].id;
}
