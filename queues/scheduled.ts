import { redis } from "../db/redis.ts";
import { queued, stream } from "./ready.ts";

const scheduled = "relay:deliveries:scheduled";

// A delivery can still be pending in PostgreSQL while waiting in the stream.
export async function scheduleDelivery(id: string, dueMs: number) {
  return redis.eval(`
    if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return 0 end
    return redis.call('ZADD', KEYS[1], ARGV[2], ARGV[1])
  `, { keys: [scheduled, queued], arguments: [id, String(dueMs)] });
}

// Run the transfer in Redis so another dispatcher cannot pick up the same batch.
export async function dispatchBatch(limit: number) {
  return redis.eval(`
    local time = redis.call('TIME')
    local now = time[1] * 1000 + math.floor(time[2] / 1000)
    local ids = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', now, 'LIMIT', 0, ARGV[1])
    for _, id in ipairs(ids) do
      redis.call('XADD', KEYS[2], '*', 'deliveryId', id)
      redis.call('SADD', KEYS[3], id)
      redis.call('ZREM', KEYS[1], id)
    end
    return #ids
  `, { keys: [scheduled, stream, queued], arguments: [String(limit)] });
}
