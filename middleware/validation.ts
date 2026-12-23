import { HttpError } from "./errorHandler.ts";
import { z } from "zod";
import type { RequestHandler } from "express";

const name = z.string().trim().min(1).max(100);
export const login = z.strictObject({
  turnstileToken: z.string().trim().min(1).max(2048),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(1024),
});
export const registration = login.extend({ name, password: z.string().min(12).max(1024) });
export const verification = registration
  .omit({ turnstileToken: true })
  .extend({ code: z.string().regex(/^\d{6}$/) });
export const endpoint = z.strictObject({
  name,
  url: z
    .string()
    .trim()
    .max(2048)
    .pipe(z.url({ protocol: /^https?$/ })),
});
export const destinationChoice = z.union([
  endpoint,
  z.strictObject({ name, receiver: z.enum(["200", "422", "503"]) }),
]);
export const endpointAction = z.strictObject({
  id: z.uuid(),
  action: z.enum(["rotate", "pause", "resume", "enable retries", "disable retries"]),
});
export const webhook = z.strictObject({
  endpointId: z.uuid(),
  eventType: z.string().trim().min(1).max(128),
  payload: z.json(),
});

export function validate(
  schema: z.ZodType,
  source: "body" | "query" | "params" = "body",
): RequestHandler {
  return (req, res, next) => {
    if (source === "body" && !req.is("application/json"))
      throw new HttpError(415, "Expected application/json");
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      throw new HttpError(400, "Invalid " + source, {
        issues: parsed.error.issues.map(({ path, message }) => ({ path, message })),
      });
    }
    res.locals[source] = parsed.data;
    next();
  };
}
