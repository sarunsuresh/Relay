import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { RequestHandler, Request, Response } from "express";
import morgan from "morgan";

export const requestId = new AsyncLocalStorage<string>();
export const assignRequestId: RequestHandler = (_req, res, next) => {
  const id = randomUUID();
  res.set("X-Request-ID", id);
  requestId.run(id, next);
};

morgan.token<Request, Response>("path", (req) =>
  /^\/in\//i.test(req.originalUrl) ? "/in/[redacted]" : req.originalUrl.split("?")[0],
);
export const logger = morgan(
  ":date[iso] :res[x-request-id] :method :path :status :response-time ms :res[content-length]",
);
