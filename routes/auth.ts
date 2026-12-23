import { HttpError, methodNotAllowed } from "../middleware/errorHandler.ts";
import { loginLimit, registrationLimit } from "../middleware/rateLimiter.ts";
import { verifyTurnstile } from "../middleware/authentication.ts";
import express, { type Request, type Response } from "express";
import { parse } from "cookie";
import { validate, login, registration } from "../middleware/validation.ts";
import { authenticate, register, refresh, logout } from "../services/auth.ts";

const cookieName = "relay_refresh";
const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/auth",
};

function refreshCookie(req: Request) {
  const token = parse(req.headers.cookie ?? "")[cookieName];
  return token && /^[a-zA-Z0-9_-]{43}$/.test(token) ? token : undefined;
}

function sendTokens(
  res: Response,
  tokens: Awaited<ReturnType<typeof authenticate>>,
  user?: { id: string; name: string; email: string },
) {
  if (!tokens) throw new HttpError(401, "Invalid or expired refresh token");
  const { accessToken, expiresIn, refreshToken, refreshTTL } = tokens;
  if (refreshToken)
    res.cookie(cookieName, refreshToken, { ...cookieOptions, maxAge: refreshTTL * 1000 });
  res.json({ ...user, accessToken, expiresIn });
}

export const auth = express.Router();
auth.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.get("Sec-Fetch-Site") === "cross-site") throw new HttpError(403, "Forbidden");
  next();
});
const json = express.json({ limit: "8kb" });

auth
  .route("/register")
  .post(
    registrationLimit,
    json,
    validate(registration),
    verifyTurnstile("register"),
    async (_req, res) => {
      const result = await register(res.locals.body);
      if (!result) throw new HttpError(409, "Email already registered");
      sendTokens(res.status(201), result.tokens, result.user);
    },
  )
  .all(methodNotAllowed("POST"));

auth
  .route("/login")
  .post(loginLimit, json, validate(login), verifyTurnstile("login"), async (_req, res) => {
    const tokens = await authenticate(res.locals.body);
    if (!tokens) throw new HttpError(401, "Invalid credentials");
    sendTokens(res, tokens);
  })
  .all(methodNotAllowed("POST"));

auth
  .route("/refresh")
  .post(json, async (req, res) => {
    const token = refreshCookie(req);
    if (!token) throw new HttpError(401, "Invalid or expired refresh token");
    sendTokens(res, await refresh(token));
  })
  .all(methodNotAllowed("POST"));

auth
  .route("/logout")
  .post(json, async (req, res) => {
    const token = refreshCookie(req);
    if (token) await logout(token);
    res.clearCookie(cookieName, cookieOptions).sendStatus(204);
  })
  .all(methodNotAllowed("POST"));
