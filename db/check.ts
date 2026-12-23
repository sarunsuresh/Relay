import { pool } from "./pool.ts";

let shutdown: Promise<void> | undefined;
function closePool() {
  shutdown ??= pool.end();
  return shutdown;
}

process.once("SIGINT", closePool);
process.once("SIGTERM", closePool);

try {
  const { rows: [session] } = await pool.query(`
    SELECT current_database() AS database, current_user AS username,
           current_setting('server_version') AS version, pg_backend_pid() AS pid
  `);
  console.log("Connected to PostgreSQL", session);

  // Two sequential queries can reuse the same PostgreSQL backend process.
  const { rows: [next] } = await pool.query("SELECT pg_backend_pid() AS pid");
  console.log("Connection reused:", session.pid === next.pid);
  console.log("Pool", {
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  });
} catch (error) {
  console.error("Database check failed", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closePool();
  console.log("Pool closed");
}
