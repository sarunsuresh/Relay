import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, exportJWK, SignJWT } from "jose";

test("Google sign-in validates the identity before accessing a workspace", async (t) => {
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: "test-client",
    POSTGRES_USER: "test", POSTGRES_PASSWORD: "test", POSTGRES_DB: "test",
  });
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  t.mock.method(globalThis, "fetch", async () => Response.json({ keys: [jwk] }));
  const { pool } = await import("../db/pool.ts");
  const { googleUser } = await import("../services/google.ts");
  const query = t.mock.method(pool, "query", async () => ({ rows: [] }));
  const token = (claims = {}) => new SignJWT({
    sub: "123", iss: "https://accounts.google.com", aud: "test-client",
    email: "example@gmail.com", email_verified: true, nonce: "challenge", ...claims,
  }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("5m").sign(privateKey);

  for (const claims of [{ aud: "another-client" }, { nonce: "wrong" },
    { email_verified: false }, { iss: "https://example.com" }]) {
    await assert.rejects(googleUser(await token(claims), "challenge"), { status: 401 });
  }
  assert.equal(query.mock.callCount(), 0);
  const valid = await token();
  await assert.rejects(googleUser(valid, "challenge"), { status: 409 });
  const user = { id: "new", role: "user" };
  query.mock.mockImplementation(async sql => ({ rows: sql.includes("INSERT") ? [user] : [] }));
  assert.deepEqual(await googleUser(valid, "challenge"), user);
  const admin = { id: "existing", role: "admin" };
  query.mock.mockImplementation(async () => ({ rows: [admin] }));
  assert.deepEqual(await googleUser(valid, "challenge"), admin);
});
