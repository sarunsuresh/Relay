import type { PoolClient } from "pg";

export async function createEvent(client: PoolClient, userId: string, eventType: string, payload: unknown) {
  const { rows } = await client.query<{ id: string }>(
    "INSERT INTO events (user_id,event_type,payload) VALUES ($1,$2,$3) RETURNING id",
    [userId, eventType, JSON.stringify(payload)]);
  return rows[0].id;
}
