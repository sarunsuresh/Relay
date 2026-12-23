import { pool } from "../db/pool.ts";

export async function createUser(name: string, email: string, passwordHash: string) {
  const { rows } = await pool.query<{ id: string; name: string; email: string }>(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, name, email`,
    [name, email, passwordHash]);
  return rows[0];
}

export async function findLogin(email: string) {
  const { rows } = await pool.query<{ id: string; role: "admin" | "user"; password_hash: string | null }>(
    "SELECT id, role, password_hash FROM users WHERE email = $1", [email]);
  return rows[0];
}
