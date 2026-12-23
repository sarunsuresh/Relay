import { setTimeout as sleep } from "node:timers/promises";
import { pool } from "../db/pool.ts";
import { redis, setting } from "../db/redis.ts";
import { dispatchDueDeliveries } from "./dispatcher.ts";
import { schedulePendingDeliveries } from "./scheduler.ts";

const pollMs = setting("SCHEDULER_INTERVAL_MS", 5000);
const dispatchMs = setting("DISPATCHER_INTERVAL_MS", 1000);
const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());

async function loop(task: () => Promise<void>, interval: number) {
  while (!stop.signal.aborted) {
    try {
      await task();
    } catch (error) {
      console.error(task.name, error instanceof Error ? error.message : "Task failed");
    }
    await sleep(interval, undefined, { signal: stop.signal }).catch(() => {});
  }
}

try {
  await redis.connect();
  console.log("Scheduler ready");
  await Promise.all([loop(schedulePendingDeliveries, pollMs), loop(dispatchDueDeliveries, dispatchMs)]);
} finally {
  if (redis.isOpen) redis.destroy();
  await pool.end();
}
