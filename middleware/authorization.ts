import { HttpError } from "./errorHandler.ts";
import type { RequestHandler } from "express";

export const requireAdmin: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (res.locals.role !== "admin") throw new HttpError(403, "Forbidden");
  next();
};
