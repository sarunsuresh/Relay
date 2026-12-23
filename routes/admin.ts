import { HttpError, methodNotAllowed } from "../middleware/errorHandler.ts";
import express, { type RequestHandler } from "express";
import { z } from "zod";
import * as reports from "../repositories/admin.ts";
import { validate } from "../middleware/validation.ts";

export const admin = express.Router();

const id = validate(z.strictObject({ id: z.uuid() }), "params");
const page = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
});
const range = z.strictObject({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
}).refine(({ from, to }) => !from || !to || Date.parse(from) < Date.parse(to), "Invalid date range");
const deliveryFilters = page.extend({
  ...range.shape,
  status: z.enum(["pending", "processing", "retrying", "succeeded", "failed"]).optional(),
}).refine(({ from, to }) => !from || !to || Date.parse(from) < Date.parse(to), "Invalid date range");

admin.route("/users").get(validate(page, "query"), async (_req, res) => {
  res.json(await reports.users(res.locals.query));
}).all(methodNotAllowed("GET, HEAD"));

admin.route("/users/:id").get(id, async (_req, res) => {
  const user = await reports.user(res.locals.params.id);
  if (!user) throw new HttpError(404, "User not found");
  res.json(user);
}).all(methodNotAllowed("GET, HEAD"));

const overview: RequestHandler = async (_req, res) => {
  const userId = res.locals.params?.id;
  const stats = await reports.overview(userId);
  if (userId && !stats.users) throw new HttpError(404, "User not found");
  res.json(stats);
};
admin.route("/overview").get(overview).all(methodNotAllowed("GET, HEAD"));
admin.route("/users/:id/usage").get(id, overview).all(methodNotAllowed("GET, HEAD"));

function list(resource: "endpoints" | "events" | "attempts"): RequestHandler {
  return async (_req, res) => {
    res.json(await reports.list(resource, res.locals.params.id, res.locals.query));
  };
}
admin.route("/users/:id/endpoints").get(id, validate(page, "query"), list("endpoints")).all(methodNotAllowed("GET, HEAD"));
admin.route("/users/:id/events").get(id, validate(page, "query"), list("events")).all(methodNotAllowed("GET, HEAD"));
admin.route("/deliveries/:id/attempts").get(id, validate(page, "query"), list("attempts")).all(methodNotAllowed("GET, HEAD"));

const deliveries: RequestHandler = async (_req, res) => {
  res.json(await reports.deliveries(res.locals.params?.id, res.locals.query));
};
admin.route("/deliveries").get(validate(deliveryFilters, "query"), deliveries).all(methodNotAllowed("GET, HEAD"));
admin.route("/users/:id/deliveries").get(id, validate(deliveryFilters, "query"), deliveries).all(methodNotAllowed("GET, HEAD"));

admin.route("/analytics").get(validate(range, "query"), async (_req, res) => {
  res.json(await reports.analytics(res.locals.query));
}).all(methodNotAllowed("GET, HEAD"));
