import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { once } from "node:events";
import { type Server } from "node:http";
import express from "express";
import { playground } from "../routes/playground.ts";
import { assignRequestId } from "../middleware/logger.ts";
import { handleError } from "../middleware/errorHandler.ts";

let server: Server;
let base: string;
before(async () => {
  const app = express();
  app.use(assignRequestId, playground, handleError);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  base = "http://127.0.0.1:" + address.port;
});
after(() => server.close());

function post(path: string, body: unknown) {
  return fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const sample = { eventType: "test.created", payload: { nested: [0, false, null] } };
for (const status of [200, 422, 503]) {
  test("echo returns the selected HTTP " + status + " and payload", async () => {
    const response = await post("/echo", { status, ...sample });
    assert.equal(response.status, status);
    const result = await response.json();
    assert.deepEqual(result.payload, sample.payload);
    assert.equal(result.eventType, sample.eventType);
    assert.equal(result.requestId, response.headers.get("x-request-id"));
  });
  test("receiver accepts unwrapped JSON with HTTP " + status, async () => {
    const response = await post("/receive/" + status, sample.payload);
    assert.equal(response.status, status);
    assert.equal(await response.text(), "");
  });
}
test("the sandbox rejects unsupported statuses and arbitrary destinations", async () => {
  assert.equal((await post("/receive/302", {})).status, 400);
  assert.equal((await post("/echo", { ...sample, status: 301 })).status, 400);
  assert.equal(
    (await post("/echo", { ...sample, status: 200, url: "https://example.com" })).status,
    400,
  );
});
test("the sandbox caps request size", async () => {
  assert.equal(
    (await post("/echo", { ...sample, status: 200, payload: "x".repeat(103000) })).status,
    413,
  );
});
