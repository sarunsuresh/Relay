import express from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { validate } from "../middleware/validation.ts";

// A fixed receiver for the public tour. No persistence, credentials or outbound calls.
export const playground = express.Router();
playground.post(
  "/echo",
  rateLimit({ windowMs: 60000, limit: 60 }),
  express.json({ limit: "100kb" }),
  validate(
    z.strictObject({
      status: z.union([z.literal(200), z.literal(422), z.literal(503)]),
      eventType: z.string().trim().min(1).max(128),
      payload: z.json(),
    }),
  ),
  (_req, res) => {
    const { status, eventType, payload } = res.locals.body;
    res
      .set("Cache-Control", "no-store")
      .status(status)
      .json({
        requestId: res.getHeader("X-Request-ID"),
        receivedAt: new Date().toISOString(),
        result:
          status === 200
            ? "Accepted"
            : status === 422
              ? "Simulated validation failure"
              : "Simulated outage",
        eventType,
        payload,
      });
  },
);

// Workers post the original JSON here through the same HTTP client as external deliveries.
playground.post(
  "/receive/:status",
  rateLimit({ windowMs: 60000, limit: 120 }),
  express.json({ limit: "100kb", strict: false }),
  validate(z.object({ status: z.enum(["200", "422", "503"]) }), "params"),
  (_req, res) => {
    res.status(Number(res.locals.params.status)).end();
  },
);
