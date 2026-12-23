// Isolated examples for the public tour. Never seeded into the live query cache.
export const destinations = [
  {
    id: "ep_b401218",
    name: "Billing API",
    url: "https://api.acme.dev/hooks/billing",
    active: true,
  },
  { id: "ep_3be2118", name: "Order service", url: "https://orders.acme.dev/events", active: true },
  { id: "ep_71be271", name: "CRM sync", url: "https://crm.acme.dev/customers", active: true },
  { id: "ep_9c31018", name: "Sandbox", url: "https://sandbox.acme.dev/relay", active: false },
];
export const examples = [
  ["payment.succeeded", 0, "succeeded", 204, 86],
  ["order.created", 1, "succeeded", 200, 142],
  ["customer.updated", 2, "failed", 503, 308],
  ["invoice.paid", 0, "pending", null, null],
  ["order.fulfilled", 1, "succeeded", 202, 119],
  ["customer.created", 2, "succeeded", 200, 204],
  ["payment.refunded", 0, "succeeded", 204, 82],
  ["order.cancelled", 1, "failed", 500, 260],
] as const;
const now = Date.now();
export const demoEvents = Array.from({ length: 1100 }, (_, i) => {
  const [type, index, original, originalCode, originalMs] = examples[i % examples.length];
  const status =
    i > 7 && (original === "pending" || (original === "failed" && i % 5 !== 0 && i % 19 !== 0))
      ? "succeeded"
      : original;
  const code =
    status === "succeeded"
      ? original === status
        ? originalCode
        : 200
      : status === "failed" && i % 3 === 0
        ? 422
        : originalCode;
  const ms =
    status === "pending"
      ? null
      : (originalMs ?? 90) + ((i * 53) % 111) + Math.round(80 * (1 + Math.sin(i / 21)));
  const retryCount =
    status === "pending" || code === 422 ? 0 : status === "failed" ? 2 : i % 11 === 0 ? 1 : 0;
  const created =
    now -
    120000 -
    Math.round(i * 2290000 + 13500000 * Math.sin(i / 11) + 720000 * Math.sin(i * 1.176));
  let cursor = created + 1800;
  const history = Array.from({ length: status === "pending" ? 0 : 1 + retryCount }, (_, n) => {
    if (n) cursor += (n === 1 ? 10000 : 30000) + ((i * 237) % 4200);
    const started = new Date(cursor).toISOString(),
      last = n === retryCount;
    const duration = last ? ms! : 120 + (i % 213);
    cursor += duration;
    return {
      number: n + 1,
      started,
      finished: new Date(cursor).toISOString(),
      status: last ? status : "failed",
      ms: duration,
      code: last ? code : 503,
    };
  });
  const id = (100455731 + i * 24735).toString(16);
  return {
    origin: i % 9 === 0 ? "playground" : i % 4 === 0 ? "api" : "webhook",
    history,
    attempts: history.length,
    id: "evt_" + id,
    deliveryId: "dlv_" + (389772930 + i * 3415).toString(16),
    target: destinations[index],
    type,
    status,
    code,
    ms,
    time: new Date(created).toISOString(),
    finished: ms ? new Date(cursor).toISOString() : null,
    payload: {
      id: type.split(".")[0] + "_" + id,
      customer_id: "cus_" + (41093 + i),
      ...(index === 2 ? { plan: "team" } : { amount: 4900 + i * 100, currency: "USD" }),
    },
  };
});
export const records = demoEvents.slice(0, 50);
export type Example = (typeof records)[number];
