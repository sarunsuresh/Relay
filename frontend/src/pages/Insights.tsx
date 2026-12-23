import { Health } from "./Health";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, Download, ReceiptText, LockKeyhole } from "lucide-react";
import { api, cache } from "../api";
import { Empty, ErrorBox, Loading, Metrics, Table } from "../components/ui";
import { demoEvents } from "../preview";
import { useRefresh, type Context } from "./Account";

type Row = {
  day: string;
  id: string;
  name: string;
  total: number;
  succeeded: number;
  failed: number;
  duration: number;
  measured: number;
};
const sample = demoEvents.map((e) => ({
  day: e.time.slice(0, 10),
  id: e.target.id,
  name: e.target.name,
  total: 1,
  succeeded: +(e.status === "succeeded"),
  failed: +(e.status === "failed"),
  duration: e.ms ?? 0,
  measured: +(e.ms !== null),
}));
function sum(rows: Row[]) {
  const count = (k: "total" | "succeeded" | "failed" | "duration" | "measured") =>
    rows.reduce((n, r) => n + r[k], 0);
  const total = count("total"),
    succeeded = count("succeeded"),
    failed = count("failed"),
    done = succeeded + failed,
    measured = count("measured");
  return {
    total,
    succeeded,
    failed,
    pending: total - done,
    rate: done ? ((100 * succeeded) / done).toFixed(1) + "%" : "—",
    latency: measured ? Math.round(count("duration") / measured) + " ms" : "—",
  };
}
function utc(offset = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
function useStats({ uid, preview }: Context) {
  const interval = useRefresh(uid);
  return useQuery({
    queryKey: ["insights", uid],
    queryFn: () => api<Row[]>("/account/insights"),
    initialData: preview ? sample : undefined,
    enabled: !preview,
    refetchInterval: +interval ? Math.max(15000, +interval) : false,
    staleTime: 0,
  });
}
export function Insights(props: Context & { compact?: boolean }) {
  const { compact, preview } = props;
  const base = preview ? "/preview" : "/console";
  const query = useStats(props);
  const [range, setRange] = useState(7);
  const [endpoint, setEndpoint] = useState("");
  const [hover, setHover] = useState("");
  if (!query.data)
    return query.isLoading ? (
      <Loading />
    ) : (
      <ErrorBox error={query.error} retry={() => query.refetch()} />
    );
  const options = new Map(query.data.map((row) => [row.id, row.name]));
  const firstDay = utc(1 - range);
  const rows = query.data.filter((r) => r.day >= firstDay && (!endpoint || r.id === endpoint));
  const stats = sum(rows);
  const points = Array.from({ length: range }, (_, i) => {
    const day = utc(i - range + 1);
    return { day, ...sum(rows.filter((r) => r.day === day)) };
  });
  const peak = Math.max(1, ...points.map((p) => p.total));
  const selected = points.find((p) => p.day === hover);
  const byEndpoint = Array.from(options, ([id, name]) => ({
    id,
    name,
    ...sum(rows.filter((r) => r.id === id)),
  }))
    .filter((r) => r.total)
    .sort((a, b) => b.total - a.total);
  return (
    <>
      {!compact && (
        <>
          <header className="page-head">
            <h1>Insights</h1>
            <p>Delivery outcomes by event date in UTC. Latency measures the latest attempt.</p>
          </header>
          <div className="filters">
            <select
              aria-label="Endpoint"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
            >
              <option value="">All endpoints</option>
              {Array.from(options, ([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <div className="segments">
              {[7, 14, 30].map((n) => (
                <button key={n} aria-pressed={range === n} onClick={() => setRange(n)}>
                  {n} days
                </button>
              ))}
            </div>
            {!preview && (
              <button
                className="textlink"
                onClick={() => {
                  void query.refetch();
                  void cache.invalidateQueries({ queryKey: ["health", props.uid] });
                }}
                disabled={query.isFetching}
              >
                Refresh
              </button>
            )}
          </div>
        </>
      )}
      <ErrorBox error={query.error} />
      <Metrics
        items={{
          Deliveries: stats.total,
          "Success rate": stats.rate,
          "Avg. latency": stats.latency,
          Failed: stats.failed,
        }}
      />
      <section className="surface volume-card">
        <div className="between">
          <h3>Delivery volume</h3>
          {compact ? (
            <Link className="textlink" to={base + "/insights"}>
              Insights <ArrowUpRight />
            </Link>
          ) : (
            <span className="subtle">Last {range} days</span>
          )}
        </div>
        <div className="legend">
          {["succeeded", "failed", "pending"].map((k) => (
            <span key={k}>
              <i className={k} />
              {k}
            </span>
          ))}
        </div>
        <div className="bars" onMouseLeave={() => setHover("")}>
          {points.map((p, i) => {
            const label =
              p.day +
              " · " +
              p.succeeded +
              " succeeded, " +
              p.failed +
              " failed, " +
              p.pending +
              " pending";
            return (
              <button
                key={p.day}
                aria-label={label}
                onMouseEnter={() => setHover(p.day)}
                onFocus={() => setHover(p.day)}
                onClick={() => setHover(p.day)}
                onBlur={() => setHover("")}
              >
                <span>
                  {(["pending", "failed", "succeeded"] as const).map((k) => (
                    <i key={k} className={k} style={{ height: (100 * p[k]) / peak + "%" }} />
                  ))}
                </span>
                <small>
                  {range === 7 || i % Math.ceil(range / 6) === 0
                    ? range === 7
                      ? p.day.slice(5).replace("-", "/")
                      : p.day.slice(-2)
                    : ""}
                </small>
              </button>
            );
          })}
        </div>
        <div className="chart-caption">
          {selected
            ? selected.day +
              " · " +
              selected.succeeded +
              " succeeded · " +
              selected.failed +
              " failed · " +
              selected.pending +
              " pending"
            : stats.total
              ? stats.succeeded +
                " succeeded · " +
                stats.failed +
                " failed · " +
                stats.pending +
                " pending"
              : "No deliveries in this period"}
        </div>
      </section>
      {!compact && <Health {...props} days={points.map((p) => p.day)} endpoint={endpoint} />}
      {!compact &&
        (byEndpoint.length ? (
          <>
            <h3 className="mb-4">Endpoint performance</h3>
            <Table headings={["Endpoint", "Deliveries", "Success rate", "Failed", "Avg. latency"]}>
              {byEndpoint.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link className="row-link" to={base + "/deliveries?endpoint=" + r.id}>
                      {r.name}
                    </Link>
                  </td>
                  <td>{r.total}</td>
                  <td>{r.rate}</td>
                  <td>{r.failed}</td>
                  <td>{r.latency}</td>
                </tr>
              ))}
            </Table>
          </>
        ) : (
          <Empty title="No activity in this range">
            <Link className="textlink" to={base + "/playground"}>
              Open the playground →
            </Link>
          </Empty>
        ))}
    </>
  );
}

const freePlan = {
  name: "Free",
  price: 0,
  volume: 1000,
  description: "For personal projects",
  features: [
    "Private incoming URLs",
    "Webhook playground and API keys",
    "Up to two retries on 5xx errors",
    "30 days of delivery insights",
  ],
};
const plans = [
  freePlan,
  {
    name: "Pro",
    price: 12,
    volume: 50000,
    description: "For growing integrations",
    features: [
      "Everything in Free",
      "Custom retry schedules",
      "Email alerts for failures",
      "90 days of delivery insights",
    ],
  },
  {
    name: "Scale",
    price: 49,
    volume: 500000,
    description: "For high-traffic teams",
    features: [
      "Everything in Pro",
      "Shared workspaces and team roles",
      "Audit log exports",
      "One year of delivery insights",
    ],
  },
];
export function Billing(props: Context) {
  const query = useStats(props);
  const plan = freePlan;
  const month = utc().slice(0, 7);
  const used = sum((query.data ?? []).filter((r) => r.day.startsWith(month))).total;
  const details = [
    "RELAY · DEMO STATEMENT",
    month + " UTC",
    "Plan: " + plan.name,
    "Example monthly price: $" + plan.price,
    "Deliveries: " + used,
    "Amount due: $0.00",
    "No payment collected.",
  ].join("\n");
  return (
    <>
      <header className="page-head">
        <h1>Billing</h1>
        <p>Premium features are not available yet. All workspaces are on Free.</p>
      </header>
      <ErrorBox error={query.error} retry={() => query.refetch()} />
      <section className="surface subscription">
        <div>
          <div className="step-label">Current plan</div>
          <h2>{plan.name} plan</h2>
          <p>
            ${plan.price} / month · {month} UTC
          </p>
        </div>
        <div>
          <div className="between">
            <b>Deliveries</b>
            <span>
              {query.data ? used.toLocaleString() : "—"} / {plan.volume.toLocaleString()}
            </span>
          </div>
          <progress max={plan.volume} value={used} />
          <p>
            {used > plan.volume
              ? "Above the sample allowance. No charges apply."
              : "Sample allowance · No enforced quota"}
          </p>
        </div>
      </section>
      <header className="page-head">
        <h3>Compare plans</h3>
        <p>Pro and Scale prices, allowances and features are proposed and may change.</p>
      </header>
      <div className="plans">
        {plans.map((p) => (
          <article className={"surface pile " + (p === plan ? "chosen" : "")} key={p.name}>
            <div>
              <div className="between">
                <h3>{p.name}</h3>
                <span className="plan-state">
                  {p === plan ? (
                    <>
                      <Check />
                      Current
                    </>
                  ) : (
                    <>
                      <LockKeyhole />
                      Coming soon
                    </>
                  )}
                </span>
              </div>
              <p>{p.description}</p>
              <div className="plan-price">
                <strong>${p.price}</strong> / month
              </div>
            </div>
            <ul>
              <li>
                <Check />
                {p.volume.toLocaleString()} deliveries / month
              </li>
              {p.features.map((feature) => (
                <li key={feature}>
                  <Check />
                  {feature}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <section className="surface between statement">
        <div>
          <h3>
            <ReceiptText /> Usage statement
          </h3>
          <p>Current month · $0.00 due</p>
        </div>
        {query.data && (
          <a
            className="btn"
            href={"data:text/plain;charset=utf-8," + encodeURIComponent(details)}
            download={"relay-demo-" + month + ".txt"}
          >
            <Download />
            Download
          </a>
        )}
      </section>
    </>
  );
}
