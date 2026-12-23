import { Pool } from "pg";

function required(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing ${name}`);
  return value;
}

function positiveInteger(name: string, fallback: number, max = 2_147_483_647): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} must be an integer between 1 and ${max}`);
  }
  return value;
}

export const pool = new Pool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: positiveInteger("DB_PORT", 5432, 65535),
  database: required("POSTGRES_DB"),
  user: required("POSTGRES_USER"),
  password: required("POSTGRES_PASSWORD"),
  max: positiveInteger("DB_POOL_MAX", 10),
  idleTimeoutMillis: positiveInteger("DB_IDLE_TIMEOUT_MS", 30_000),
  connectionTimeoutMillis: positiveInteger("DB_CONNECTION_TIMEOUT_MS", 5_000),
});

pool.on("error", (error) => {
  console.error("Unexpected idle PostgreSQL connection error", error.message);
});

export async function transaction<T>(work: (client: import("pg").PoolClient) => Promise<T>) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original failure and remove this session from the pool.
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}
