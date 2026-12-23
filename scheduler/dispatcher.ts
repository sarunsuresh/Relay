import { setting } from "../db/redis.ts";
import { dispatchBatch } from "../queues/scheduled.ts";

const batchSize = setting("DISPATCHER_BATCH_SIZE", 100);

export async function dispatchDueDeliveries() {
  const count = await dispatchBatch(batchSize);
  if (count) console.log("Dispatched", count);
}
