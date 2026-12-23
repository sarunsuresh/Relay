import { createClient } from "redis";

export function setting(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
    throw new Error(`Invalid ${name}`);
  }
  return value;
}

// Only the scheduler and workers import this module. Each process owns its client.
export const redis = createClient({
  url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
  disableOfflineQueue: true,
});
redis.on("error", error => console.error("Redis connection error", error.code ?? error.name));
