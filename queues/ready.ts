import { redis } from "../db/redis.ts";

export const stream = "relay:deliveries:ready";
export const queued = "relay:deliveries:queued";
const group = "relay:delivery-workers";

export async function ensureConsumerGroup() {
  try {
    // Start at zero so a worker started later receives the existing backlog.
    await redis.xGroupCreate(stream, group, "0", { MKSTREAM: true });
  } catch (error) {
    if (!(error instanceof Error && error.message.startsWith("BUSYGROUP"))) throw error;
  }
}

export async function readDelivery(consumer: string, blockMs: number) {
  const result = await redis.xReadGroup(group, consumer, { key: stream, id: ">" },
    { COUNT: 1, BLOCK: blockMs });
  return result?.[0]?.messages[0];
}

export async function acknowledgeDelivery(messageId: string, deliveryId: string) {
  // This stream has one group. Delete completed entries to bound memory usage.
  await redis.multi()
    .xAck(stream, group, messageId)
    .xDel(stream, messageId)
    .sRem(queued, deliveryId)
    .exec();
}
