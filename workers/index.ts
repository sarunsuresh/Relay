import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { pool } from "../db/pool.ts";
import { redis, setting } from "../db/redis.ts";
import { ensureConsumerGroup, readDelivery, acknowledgeDelivery } from "../queues/ready.ts";
import { executeDelivery } from "../services/delivery.ts";

const worker = `worker-${randomUUID()}`;
const blockMs = setting("WORKER_BLOCK_MS", 5000);
let stopping = false;
function stop() {
  stopping = true;
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

try {
  await redis.connect();
  await ensureConsumerGroup();
  console.log(worker, "ready");
  // One outstanding read per process. No other work needs this client while it blocks.
  while (!stopping) {
    try {
      const entry = await readDelivery(worker, blockMs);
      if (!entry) continue;
      const id = entry.message.deliveryId;
      const outcome = await executeDelivery(id, worker);
      await acknowledgeDelivery(entry.id, id);
      console.log(worker, id, outcome);
    } catch (error) {
      // Keep unconfirmed work in the consumer group's pending list.
      console.error(worker, error instanceof Error ? error.message : "Processing failed");
      if (!stopping) await sleep(1000);
    }
  }
} finally {
  if (redis.isOpen) redis.destroy();
  await pool.end();
}
