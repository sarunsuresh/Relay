import { HttpError, methodNotAllowed } from "../middleware/errorHandler.ts";
import express from "express";
import { validate, webhook } from "../middleware/validation.ts";
import { submitWebhook } from "../services/webhooks.ts";

export const webhooks = express.Router();
webhooks.route("/").post(validate(webhook), async (_req, res) => {
  const result = await submitWebhook(res.locals.userId, res.locals.body);
  if (!result) throw new HttpError(404, "Unknown or inactive endpoint");
  res.status(202).json(result);
}).all(methodNotAllowed("POST"));
