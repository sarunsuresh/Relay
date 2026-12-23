import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

function list(name: string) {
  return process.env[name]?.split(",").map(s => s.trim()).filter(Boolean) ?? [];
}
const origins = new Set(list("PRIVATE_ORIGINS").map(value => new URL(value).origin));
const networks = list("PRIVATE_CIDRS").map(value => ipaddr.parseCIDR(value));

function permitted(url: URL, address: string) {
  const ip = ipaddr.process(address);
  if (["168.63.129.16", "fd00:ec2::254"].includes(ip.toString())) return false;
  const range = ip.range();
  if (range === "private" || range === "uniqueLocal") {
    return origins.has(url.origin) && networks.some(([network, bits]) =>
      network.kind() === ip.kind() && ip.match(network, bits));
  }
  return range === "unicast" && url.protocol === "https:" && !origins.has(url.origin);
}

export class DestinationError extends Error {}

async function resolveDestination(value: string) {
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new DestinationError("Invalid destination");
  }
  if (process.env.NODE_ENV !== "production" && (
      (process.env.ALLOW_LOCAL_RECEIVER === "true" && url.href === "http://127.0.0.1:4000/receive")
      || /^http:\/\/127\.0\.0\.1:3000\/playground\/receive\/(200|422|503)$/.test(url.href))) {
    return { url, address: "127.0.0.1" };
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const records = await lookup(host, { all: true }).catch(() => {
    throw new DestinationError("DNS lookup failed");
  });
  if (!records.length || !records.every(record => permitted(url, record.address))) {
    throw new DestinationError("Destination denied");
  }
  return { url, address: records[0].address };
}

export async function destination(value: string, signal = AbortSignal.timeout(5000)) {
  // System DNS lookups cannot be cancelled. Stop waiting when the deadline expires.
  let rejectTimeout: () => void;
  const timeout = new Promise<never>((_, reject) => {
    rejectTimeout = () => reject(signal.reason);
    signal.addEventListener("abort", rejectTimeout, { once: true });
  });
  try {
    signal.throwIfAborted();
    return await Promise.race([resolveDestination(value), timeout]);
  } finally {
    signal.removeEventListener("abort", rejectTimeout!);
  }
}

export async function deliver(value: string, eventId: string, payload: unknown) {
  const signal = AbortSignal.timeout(5000);
  const { url, address } = await destination(value, signal);
  const transport = url.protocol === "https:" ? https : http;
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  // Pin the validated address while retaining the original HTTP host and TLS name.
  return new Promise<number>((resolve, reject) => {
    const req = transport.request({
      hostname: address, port: url.port || undefined, agent: false,
      servername: isIP(hostname) ? undefined : hostname,
      method: "POST", path: url.pathname + url.search,
      headers: { Host: url.host, "Content-Type": "application/json", "X-Relay-Event-Id": eventId },
      signal,
    }, response => {
      resolve(response.statusCode!);
      response.destroy();
    });
    req.on("error", error => reject(signal.aborted ? signal.reason : error));
    req.end(JSON.stringify(payload));
  });
}
