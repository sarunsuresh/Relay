import { setting } from "../db/redis.ts";
import { findSchedulableDeliveries } from "../repositories/deliveries.ts";
import { scheduleDelivery } from "../queues/scheduled.ts";

const batchSize = setting("SCHEDULER_BATCH_SIZE", 100);
const lookahead = setting("SCHEDULER_LOOKAHEAD_MS", 60_000);

// Page through the backlog so already queued rows cannot monopolize the first batch.
let cursor: { due: string; id: string } | undefined;

export async function schedulePendingDeliveries() {
  const batch = await findSchedulableDeliveries(lookahead, batchSize, cursor);
  const counts = await Promise.all(batch.map(row => scheduleDelivery(row.id, Number(row.due_ms))));
  cursor = batch.length === batchSize ? batch.at(-1) : undefined;
  const added = counts.filter(count => count === 1).length;
  if (added) console.log("Scheduled", added);
}
