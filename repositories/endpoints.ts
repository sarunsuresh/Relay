import type { PoolClient } from "pg";
import { pool } from "../db/pool.ts";

export async function createEndpoint(userId: string, name: string, url: string) {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO endpoints (user_id, name, url) VALUES ($1, $2, $3) RETURNING id",
    [userId, name, url]);
  return rows[0].id;
}

export async function findActiveEndpoint(client: PoolClient, userId: string, endpointId: string) {
  const { rows } = await client.query<{ url: string }>(
    "SELECT url FROM endpoints WHERE id=$1 AND user_id=$2 AND is_active FOR SHARE", [endpointId, userId]);
  return rows[0];
}
