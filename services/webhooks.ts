import { transaction } from "../db/pool.ts";
import { findActiveEndpoint } from "../repositories/endpoints.ts";
import { createEvent } from "../repositories/events.ts";
import { createPendingDelivery } from "../repositories/deliveries.ts";

type Webhook = { endpointId: string; eventType: string; payload: unknown };

export async function submitWebhook(
  userId: string,
  { endpointId, eventType, payload }: Webhook,
  origin: "api" | "playground",
) {
  return transaction(async (client) => {
    const target = await findActiveEndpoint(client, userId, endpointId);
    if (!target) return;
    const id = await createEvent(client, userId, eventType, payload, origin);
    const deliveryId = await createPendingDelivery(client, userId, id, endpointId);
    return { id, deliveryId, status: "pending" };
  });
}
