import express from "express";
import { incomingLimit } from "../middleware/rateLimiter.ts";
import { HttpError } from "../middleware/errorHandler.ts";
import { transaction } from "../db/pool.ts";
import { createEvent } from "../repositories/events.ts";
import { createPendingDelivery } from "../repositories/deliveries.ts";

export const incoming = express.Router();
incoming.post(
  "/:token",
  incomingLimit,
  express.json({ limit: "100kb", type: ["application/json", "application/*+json"], strict: false }),
  async (req, res) => {
    if (req.body === undefined) throw new HttpError(415, "Send a JSON payload");
    const type =
      req.get("X-Event-Type") || req.get("X-GitHub-Event") || req.body?.type || req.body?.event;
    const eventType =
      typeof type === "string" && type.trim() ? type.trim().slice(0, 128) : "webhook.received";
    await transaction(async (client) => {
      const {
        rows: [target],
      } = await client.query(
        "SELECT id,user_id FROM endpoints WHERE incoming_token=$1 AND is_active FOR SHARE",
        [req.params.token],
      );
      if (!target) throw new HttpError(404, "Unknown incoming URL");
      const id = await createEvent(client, target.user_id, eventType, req.body, "webhook");
      await createPendingDelivery(client, target.user_id, id, target.id);
    });
    res.status(202).json({ accepted: true });
  },
);
