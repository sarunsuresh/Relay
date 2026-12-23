import { HttpError } from "./errorHandler.ts";
import { randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import { SignJWT, jwtVerify } from "jose";

const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
const expectedHostname = process.env.TURNSTILE_HOSTNAME?.trim().toLowerCase();
const testKey = /^[123]x0+AA$/.test(turnstileSecret ?? "");

type Verification = {
  success: boolean;
  action?: string;
  hostname?: string;
  metadata?: { result_with_testing_key?: boolean };
};

export function verifyTurnstile(action: "login" | "register"): RequestHandler {
  return async (_req, res, next) => {
    const unavailable = new HttpError(503, "Verification unavailable. Please try again later.");
    if (!turnstileSecret || (!testKey && !expectedHostname)) throw unavailable;
    if (testKey && process.env.NODE_ENV === "production") throw unavailable;

    const { turnstileToken, ...credentials } = res.locals.body;
    let result: Verification;
    try {
      const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: new URLSearchParams({ secret: turnstileSecret, response: turnstileToken }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw unavailable;
      result = await response.json();
    } catch {
      throw unavailable;
    }
    // Cloudflare's dummy responses have a fixed hostname and omit the action.
    const matches = testKey
      ? turnstileToken === "XXXX.DUMMY.TOKEN.XXXX"
      : result?.action === action &&
        result?.hostname === expectedHostname &&
        !result?.metadata?.result_with_testing_key;
    if (result?.success !== true || !matches) {
      throw new HttpError(403, "Verification failed or expired. Please try again.");
    }
    res.locals.body = credentials;
    next();
  };
}

const secret = new TextEncoder().encode(process.env.JWT_SECRET);
if (secret.length < 32) throw new Error("JWT_SECRET requires at least 32 random bytes");

export function signAccessToken(userId: string, role: "admin" | "user", accessTTL: number) {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("relay")
    .setAudience("relay-api")
    .setSubject(userId)
    .setJti(randomBytes(16).toString("hex"))
    .setIssuedAt()
    .setExpirationTime(`${accessTTL}s`)
    .sign(secret);
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = req.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret, {
        algorithms: ["HS256"],
        issuer: "relay",
        audience: "relay-api",
        requiredClaims: ["exp", "sub"],
      });
      if (payload.sub && (payload.role === "admin" || payload.role === "user")) {
        res.locals.role = payload.role;
        res.locals.userId = payload.sub;
        return next();
      }
    } catch {
      // Invalid and expired tokens receive the same response.
    }
  }
  res.set("WWW-Authenticate", "Bearer");
  throw new HttpError(401, "Valid access token required");
};
