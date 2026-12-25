import { createRemoteJWKSet, jwtVerify } from "jose";
import { HttpError } from "../middleware/errorHandler.ts";
import { pool } from "../db/pool.ts";

export const googleClient = process.env.GOOGLE_CLIENT_ID?.trim();
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function googleUser(credential: unknown, nonce?: string) {
  const invalid = new HttpError(401, "Google sign-in expired or failed. Refresh and try again.");
  if (!googleClient || !nonce || typeof credential !== "string") throw invalid;
  const { payload } = await jwtVerify(credential, keys, {
    algorithms: ["RS256"],
    issuer: ["accounts.google.com", "https://accounts.google.com"],
    audience: googleClient,
    requiredClaims: ["exp", "iat", "sub"],
    maxTokenAge: "10m",
  }).catch(() => { throw invalid; });
  const { sub, email, name } = payload;
  if (payload.nonce !== nonce || typeof sub !== "string" || !sub ||
      typeof email !== "string" || !email || payload.email_verified !== true) throw invalid;

  // Only a previously bound Google subject can access an existing workspace.
  const result = await pool.query<{ id: string; role: "user" | "admin" }>(
    "SELECT id, role FROM users WHERE google_subject=$1", [sub]);
  if (result.rows[0]) return result.rows[0];
  // Google cannot guarantee ongoing mailbox ownership for third-party addresses.
  if (!email.endsWith("@gmail.com") && !payload.hd)
    throw new HttpError(403, "Use a Gmail or Google Workspace account to sign up.");
  const created = await pool.query<{ id: string; role: "user" | "admin" }>(
    `INSERT INTO users(name,email,google_subject) VALUES ($1,$2,$3)
     ON CONFLICT DO NOTHING RETURNING id,role`,
    [typeof name === "string" && name.trim() ? name.trim().slice(0,80) : email.split("@")[0],
     email.toLowerCase(), sub]);
  if (!created.rows[0]) throw new HttpError(409, "Account already exists. Use your original sign-in method.");
  return created.rows[0];
}
