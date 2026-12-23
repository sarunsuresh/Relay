import { HttpError, methodNotAllowed } from "../middleware/errorHandler.ts";
import express from "express";
import { validate, webhook } from "../middleware/validation.ts";
import { submitWebhook } from "../services/webhooks.ts";

export const webhooks = express.Router();
webhooks
  .route(["/", "/test"])
  .post(validate(webhook), async (req, res) => {
    const result = await submitWebhook(
      res.locals.userId,
      res.locals.body,
      req.path === "/" ? "api" : "playground",
    );
    if (!result) throw new HttpError(404, "Unknown or inactive endpoint");
    res.status(202).json(result);
  })
  .all(methodNotAllowed("POST"));
