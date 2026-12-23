import { HttpError } from "./errorHandler.ts";
import { rateLimit } from "express-rate-limit";

function ipLimit(name: string, fallback: number, failedOnly = false) {
  const limit = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error(`Invalid ${name}`);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests: failedOnly,
    // Only client errors should consume the failed-login allowance.
    requestWasSuccessful: (_req, res) => res.statusCode < 400 || res.statusCode >= 500,
    handler: (_req, _res, next) => {
      next(new HttpError(429, "Too many requests. Please try again later."));
    },
  });
}

export const registrationLimit = ipLimit("REGISTER_LIMIT_PER_15_MIN", 5);
export const loginLimit = ipLimit("LOGIN_FAILURES_PER_15_MIN", 10, true);
export const incomingLimit = ipLimit("INGRESS_LIMIT_PER_15_MIN", 600);
export const verificationLimit = ipLimit("VERIFY_LIMIT_PER_15_MIN", 15);
