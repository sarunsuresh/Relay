import { pool } from "../db/pool.ts";

export async function storeToken(userId: string, hash: string, ttl: number, previous?: string) {
  // Revoke and replace atomically so only one concurrent request can claim the old token.
  const result = await pool.query(`
      WITH revoked AS (
        UPDATE refresh_tokens SET revoked_at = now()
        WHERE token_hash = $4 AND user_id = $1 AND revoked_at IS NULL AND expires_at > now()
        RETURNING id
      )
      INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
      SELECT $1::uuid, $2, now() + $3 * interval '1 second'
      WHERE $4::text IS NULL OR EXISTS (SELECT 1 FROM revoked)`,
      [userId, hash, ttl, previous ?? null]);
  return result.rowCount === 1;
}

export async function findSession(hash: string, rotationWindow: number) {
  const { rows: [session] } = await pool.query<{user_id: string; role: "user" | "admin"; rotate: boolean}>(`SELECT user_id, users.role,
    expires_at <= now() + $2 * interval '1 second' AS rotate
    FROM refresh_tokens JOIN users ON users.id = user_id
    WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()`,
    [hash, rotationWindow]);
  return session;
}

export async function revokeToken(hash: string) {
  await pool.query("UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL", [hash]);
}
