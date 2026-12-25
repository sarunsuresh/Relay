import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { signAccessToken } from "../middleware/authentication.ts";
import { createUser, findLogin } from "../repositories/users.ts";
import { findSession, revokeToken, storeToken } from "../repositories/refreshTokens.ts";

function seconds(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`Invalid ${name}`);
  return value;
}
const accessTTL = seconds("ACCESS_TOKEN_SECONDS", 3600);
const refreshTTL = seconds("REFRESH_TOKEN_SECONDS", 604800);
const rotationWindow = seconds("REFRESH_ROTATION_SECONDS", 3600);
if (rotationWindow >= refreshTTL) throw new Error("Rotation window must be shorter than refresh lifetime");

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function issue(userId: string, role: "admin" | "user", rotate = true, previous?: string) {
  const accessToken = await signAccessToken(userId, role, accessTTL);
  const refreshToken = rotate ? randomBytes(32).toString("base64url") : undefined;
  if (refreshToken && !await storeToken(userId, digest(refreshToken), refreshTTL, previous)) return;
  return { accessToken, expiresIn: accessTTL, refreshToken, refreshTTL };
}

type Credentials = { email: string; password: string };

export async function register(input: Credentials & { name: string }) {
  const salt = randomBytes(16).toString("hex");
  const hash = await derive(input.password, salt);
  const user = await createUser(input.name, input.email, `scrypt$${salt}$${hash.toString("hex")}`);
  if (!user) return;
  return { user, tokens: await issue(user.id, "user") };
}

export async function authenticate(input: Credentials) {
  const user = await findLogin(input.email);
  const [, salt, hash] = (user?.password_hash ?? "").split("$");
  const key = await derive(input.password, salt || "missing-user");
  const expected = Buffer.from(hash ?? "", "hex");
  if (!user || expected.length !== key.length || !timingSafeEqual(key, expected)) return;
  return issue(user.id, user.role);
}

export async function refresh(token: string) {
  const hash = digest(token);
  const session = await findSession(hash, rotationWindow);
  if (session) return issue(session.user_id, session.role, session.rotate, hash);
}

export async function logout(token: string) {
  await revokeToken(digest(token));
}

export function googleSession(user: { id: string; role: "admin" | "user" }) {
  return issue(user.id, user.role);
}
