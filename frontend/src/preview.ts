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
export const records = Array.from({ length: 24 }, (_, i) => {
  const [type, index, status, code, ms] = examples[i % examples.length];
  const created = now - (i + 1) ** 2 * 870000;
  const id = (100455731 + i * 24735).toString(16);
  return {
    id: "evt_" + id,
    deliveryId: "dlv_" + (389772930 + i * 3415).toString(16),
    target: destinations[index],
    type,
    status,
    code,
    ms,
    time: new Date(created).toISOString(),
    finished: ms ? new Date(created + 2000 + ms).toISOString() : null,
    payload: {
      id: type.split(".")[0] + "_" + id,
      customer_id: "cus_" + (41093 + i),
      ...(index === 2 ? { plan: "team" } : { amount: 4900 + i * 100, currency: "USD" }),
    },
  };
});
export type Example = (typeof records)[number];
