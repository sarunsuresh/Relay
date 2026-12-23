import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { ErrorBox, Loading } from "../components/ui";
import { demoEvents } from "../preview";
import { useRefresh, type Context } from "./Account";
import "./health.css";

const blank = {
  attempts: 0,
  failures: 0,
  serverErrors: 0,
  clientErrors: 0,
  networkErrors: 0,
  retries: 0,
  delay: 0,
  minutes: 0,
  available: 0,
  duration: 0,
};
type Counts = typeof blank;
type Bucket = Counts & { id: string; name: string; day: string; hour: number };
function examples() {
  const minutes = new Map<string, Bucket>();
  for (const e of demoEvents) {
    e.history.forEach((a, i) => {
      const key = e.target.id + a.started.slice(0, 16);
      const row = minutes.get(key) ?? {
        ...blank,
        id: e.target.id,
        name: e.target.name,
        day: a.started.slice(0, 10),
        hour: Number(a.started.slice(11, 13)),
        minutes: 1,
        available: 1,
      };
      row.attempts++;
      row.duration += a.ms;
      if (a.status === "failed") row.failures++;
      if (a.code === null) {
        row.networkErrors++;
        row.available = 0;
      } else if (a.code >= 500) {
        row.serverErrors++;
        row.available = 0;
      } else if (a.code >= 400) row.clientErrors++;
      if (i) {
        row.retries++;
        row.delay += (Date.parse(a.started) - Date.parse(e.history[i - 1].finished)) / 1000;
      }
      minutes.set(key, row);
    });
  }
  return [...minutes.values()];
}
function aggregate(rows: Counts[]) {
  const result = { ...blank };
  for (const row of rows)
    for (const key of Object.keys(blank) as (keyof Counts)[]) result[key] += row[key];
  return result;
}
function rate(row: Counts) {
  return row.minutes ? ((100 * row.available) / row.minutes).toFixed(1) + "%" : "—";
}

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const padded = (n: number) => String(n).padStart(2, "0");
function Heatmap({ rows, all }: { rows: Bucket[]; all: Counts }) {
  const [active, setActive] = useState<number>();
  const grid = Array.from({ length: 168 }, () => ({ failures: 0, attempts: 0 }));
  for (const row of rows) {
    const cell = grid[((new Date(row.day).getUTCDay() + 6) % 7) * 24 + row.hour];
    cell.failures += row.failures;
    cell.attempts += row.attempts;
  }
  function label(index: number) {
    const { failures, attempts } = grid[index];
    return (
      weekdays[Math.floor(index / 24)] +
      " " +
      padded(index % 24) +
      ":00 UTC · " +
      (attempts ? failures + " failed / " + attempts + " attempts" : "No traffic")
    );
  }
  const other = all.failures - all.serverErrors - all.networkErrors - all.clientErrors;
  return (
    <section className="surface health-card">
      <div className="between">
        <h3>Failure heatmap</h3>
        <small>Hourly · UTC</small>
      </div>
      <p>Failed attempts by weekday and hour, including failures that later recovered.</p>
      <div className="heat-layout">
        <div>
          <div className="heat-grid" onMouseLeave={() => setActive(undefined)}>
            <span />
            {grid.slice(0, 24).map((_, h) => (
              <small key={h}>{h % 3 === 0 ? padded(h) : ""}</small>
            ))}
            {weekdays.map((day, d) => (
              <div className="heat-week" key={day}>
                <small>{day}</small>
                {grid.slice(d * 24, d * 24 + 24).map(({ attempts, failures }, h) => {
                  const index = d * 24 + h;
                  return (
                    <button
                      key={index}
                      className={"heat-cell level-" + (!attempts ? "empty" : Math.min(failures, 3))}
                      aria-label={label(index)}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => setActive(index)}
                      onFocus={() => setActive(index)}
                      onKeyDown={(e) => {
                        const offset = (
                          { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 } as Record<
                            string,
                            number
                          >
                        )[e.key];
                        if (!offset) return;
                        e.preventDefault();
                        e.currentTarget
                          .closest(".heat-grid")
                          ?.querySelectorAll("button")
                          [index + offset]?.focus();
                      }}
                      tabIndex={index === (active ?? 0) ? 0 : -1}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="heat-key">
            {["No traffic", "0", "1", "2", "3+"].map((v, i) => (
              <span key={v}>
                <i className={"level-" + (i === 0 ? "empty" : i - 1)} />
                {v}
              </span>
            ))}
          </div>
          <div className="chart-caption" aria-live="polite">
            {active == null ? "Select a square to inspect attempts" : label(active)}
          </div>
        </div>
        <div className="reason">
          <b>{all.failures.toLocaleString()} failed attempts</b>
          {(
            [
              ["5xx · Server", all.serverErrors],
              ["4xx · Request", all.clientErrors],
              ["No response", all.networkErrors],
              ["Other", other],
            ] as const
          ).map(([name, n]) => (
            <div key={name}>
              <div className="between">
                <span>{name}</span>
                <b>{n}</b>
              </div>
              <div className="rail">
                <i style={{ width: (all.failures ? (100 * n) / all.failures : 0) + "%" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
type Day = Counts & { day: string };
function Trend({ points, all, retry = false }: { points: Day[]; all: Counts; retry?: boolean }) {
  const [index, setIndex] = useState<number>();
  const value = (p: Counts) => (retry ? p.delay / p.retries : p.duration / p.attempts);
  const unit = retry ? "s" : "ms";
  const display = (p: Counts) =>
    Number.isFinite(value(p)) ? value(p).toFixed(retry ? 1 : 0) + unit : "—";
  const peak = Math.max(1, ...points.map((p) => value(p) || 0));
  const selected = index === undefined ? null : points[index];
  return (
    <section className="surface health-card">
      <div className="between">
        <h3>{retry ? "Retry wait" : "Response time"}</h3>
        <strong>{display(all)}</strong>
      </div>
      <p>
        {retry
          ? "Time from a failed attempt finishing to the next one starting."
          : "Average time spent waiting for the destination per attempt."}
      </p>
      <div className={"trend" + (retry ? " retry" : "")} onMouseLeave={() => setIndex(undefined)}>
        {points.map((point, i) => (
          <button
            key={point.day}
            aria-label={point.day + " " + display(point)}
            onFocus={() => setIndex(i)}
            onClick={() => setIndex(i)}
            onMouseEnter={() => setIndex(i)}
          >
            <i style={{ height: Math.max(0, (100 * (value(point) || 0)) / peak) + "%" }} />
          </button>
        ))}
      </div>
      <div className="between">
        <small>{points[0].day}</small>
        <small>{points.at(-1)!.day}</small>
      </div>
      <div className="chart-caption">
        {selected ? selected.day + " · " + display(selected) + " · " : ""}
        {retry ? (selected ?? all).retries + " retries" : (selected ?? all).attempts + " attempts"}
      </div>
    </section>
  );
}
function Uptime({ points, all }: { points: Day[]; all: Counts }) {
  const [day, setDay] = useState("");
  const selected = points.find((p) => p.day === day);
  return (
    <section className="surface health-card">
      <div className="between">
        <h3>Observed uptime</h3>
        <strong>{rate(all)}</strong>
      </div>
      <p>
        Based on traffic only. Each endpoint counts once per minute with completed attempts. A 5xx
        or missing response marks that minute down. A 4xx means the server responded. No background
        probes.
      </p>
      <div className="uptime" onMouseLeave={() => setDay("")}>
        {points.map((p) => (
          <button
            key={p.day}
            onMouseEnter={() => setDay(p.day)}
            onClick={() => setDay(p.day)}
            onFocus={() => setDay(p.day)}
            aria-label={p.day + " " + rate(p)}
            style={{
              background: p.minutes
                ? "linear-gradient(to top,#167b6a " +
                  (100 * p.available) / p.minutes +
                  "%,#e46c43 0)"
                : "#eaeae5",
            }}
          />
        ))}
      </div>
      <div className="between">
        <small>{points[0].day}</small>
        <small>{points.at(-1)!.day}</small>
      </div>
      <div className="heat-key">
        <span>
          <i style={{ background: "#167b6a" }} />
          Up
        </span>
        <span>
          <i style={{ background: "#e46c43" }} />
          Down
        </span>
        <span>
          <i className="level-empty" />
          Unobserved
        </span>
      </div>
      <div className="chart-caption">
        {selected ? selected.day + " · " + rate(selected) + " · " : ""}
        {(selected ?? all).available} up / {(selected ?? all).minutes} observed endpoint-minutes
      </div>
    </section>
  );
}
export function Health({
  uid,
  preview,
  days,
  endpoint,
}: Context & { days: string[]; endpoint: string }) {
  const interval = useRefresh(uid);
  const data = useQuery({
    queryKey: ["health", uid],
    queryFn: () => api<Bucket[]>("/account/health"),
    enabled: !preview,
    initialData: preview ? examples : undefined,
    refetchInterval: +interval ? Math.max(15000, +interval) : false,
    staleTime: 0,
  });
  if (!data.data)
    return data.isLoading ? (
      <Loading />
    ) : (
      <ErrorBox error={data.error} retry={() => data.refetch()} />
    );
  const rows = data.data.filter((r) => r.day >= days[0] && (!endpoint || r.id === endpoint));
  const points = days.map((day) => ({ day, ...aggregate(rows.filter((r) => r.day === day)) }));
  const all = aggregate(points);
  return (
    <div className="health">
      <ErrorBox error={data.error} />
      <Heatmap rows={rows} all={all} />
      <Uptime points={points} all={all} />
      <div className="trends">
        <Trend points={points} all={all} />
        <Trend retry points={points} all={all} />
      </div>
      <small>
        Attempt charts use attempt start time in UTC. Paused destinations are excluded. Enable 5xx
        retries in an endpoint’s settings to collect retry timing.
      </small>
    </div>
  );
}
