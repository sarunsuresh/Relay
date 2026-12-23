import { readFile, readdir } from "node:fs/promises";
import { pool } from "./pool.ts";

const directory = new URL("../migrations/", import.meta.url);

async function run(command: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (command === "verify") {
      const checks = await readFile(new URL("./verify.sql", import.meta.url), "utf8");
      await client.query(checks);
      await client.query("ROLLBACK");
      console.log("Schema checks passed. Test data rolled back.");
      return;
    }

    if (command !== "up" && command !== "down") throw new Error("Expected up, down or verify");
    const versions = (await readdir(directory))
      .filter(file => file.endsWith(".up.sql"))
      .map(file => file.slice(0, -".up.sql".length))
      .sort();

    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    await client.query("LOCK TABLE schema_migrations IN EXCLUSIVE MODE");
    const { rows } = await client.query("SELECT version FROM schema_migrations ORDER BY version");
    if (rows.some((row, i) => row.version !== versions[i])) {
      throw new Error("Migration files do not match the applied history");
    }

    const pending = command === "up" ? versions.slice(rows.length) : rows.slice(-1).map(row => row.version);
    for (const version of pending) {
      const sql = await readFile(new URL(`${version}.${command}.sql`, directory), "utf8");
      await client.query(sql);
      if (command === "up") {
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]);
      } else {
        await client.query("DELETE FROM schema_migrations WHERE version = $1", [version]);
      }
    }
    await client.query("COMMIT");
    console.log(pending.length ? `${command}: ${pending.join(", ")}` : "No migrations to run");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

try {
  await run(process.argv[2] ?? "up");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
