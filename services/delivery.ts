import { retryDelaySeconds } from "./retry.ts";
import { transaction } from "../db/pool.ts";
import {
  claimDelivery,
  createDeliveryAttempt,
  finishDelivery,
} from "../repositories/deliveries.ts";
import { deliver } from "./destination.ts";

export async function executeDelivery(id: string, worker: string) {
  const job = await transaction(async (client) => {
    const claim = await claimDelivery(client, id, worker);
    if (claim) await createDeliveryAttempt(client, id, claim.attempt_count);
    return claim;
  });
  if (!job) return "skipped";

  // No database connection is held while the receiver processes the request.
  const start = performance.now();
  let status: number | null = null;
  let error: string | null = null;
  if (!job.is_active) {
    error = "Endpoint inactive";
  } else {
    try {
      status = await deliver(job.url, job.event_id, job.payload);
      if (status < 200 || status >= 300) error = "Destination rejected event";
    } catch (cause) {
      error =
        cause instanceof DOMException && cause.name === "TimeoutError"
          ? "Destination timed out"
          : "Delivery unconfirmed";
    }
  }
  const duration = Math.round(performance.now() - start);
  const outcome = error ? "failed" : "succeeded";
  const retrySeconds = retryDelaySeconds(job, status);
  await transaction((client) =>
    finishDelivery(client, id, job.attempt_count, {
      outcome,
      status,
      error,
      duration,
      retrySeconds,
    }),
  );
  return retrySeconds ? "retrying" : outcome;
}
