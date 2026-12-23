import { HttpError, methodNotAllowed } from "../middleware/errorHandler.ts";
import express from "express";
import { endpoint, validate } from "../middleware/validation.ts";
import { registerEndpoint } from "../services/endpoints.ts";

export const endpoints = express.Router();
endpoints.route("/").post(validate(endpoint), async (_req, res) => {
  const endpointId = await registerEndpoint(res.locals.userId, res.locals.body);
  if (!endpointId) throw new HttpError(400, "Destination not permitted or unreachable by DNS");
  res.status(201).json({ endpointId });
}).all(methodNotAllowed("POST"));
