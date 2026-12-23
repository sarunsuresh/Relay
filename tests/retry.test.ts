import assert from "node:assert/strict";
import { test } from "node:test";
import { retryDelaySeconds } from "../services/retry.ts";

const job = { retry_enabled: true, attempt_count: 1, max_attempts: 3 };

test("only opted-in endpoints retry explicit 5xx responses", () => {
  assert.equal(retryDelaySeconds({ ...job, retry_enabled: false }, 503), null);
  for (const status of [null, 200, 302, 422, 429, 499, 600]) {
    assert.equal(retryDelaySeconds(job, status), null);
  }
});

test("retry delay increases and never exceeds two retries or the job limit", () => {
  assert.equal(retryDelaySeconds(job, 500), 10);
  assert.equal(retryDelaySeconds({ ...job, attempt_count: 2 }, 503), 30);
  assert.equal(retryDelaySeconds({ ...job, attempt_count: 3 }, 503), null);
  assert.equal(retryDelaySeconds({ ...job, attempt_count: 3, max_attempts: 6 }, 503), null);
  assert.equal(retryDelaySeconds({ ...job, max_attempts: 1 }, 503), null);
});
