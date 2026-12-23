import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, RefreshCw } from "lucide-react";
import { api, cache } from "../api";
import {
  date,
  Empty,
  ErrorBox,
  Loading,
  Meta,
  Metrics,
  Panel,
  short,
  Status,
  Table,
} from "../components/ui";

type Stats = {
  users: number;
  events: number;
  endpoints: number;
  deliveries: number;
  failed: number;
  succeeded: number;
  pending: number;
  processing: number;
  retrying: number;
  avg_attempt_ms: number | null;
  success_pct: number | null;
};
type Day = { day: string; deliveries: number; succeeded: number; failed: number };
type User = { id: string; email: string; name: string; role: string; created_at: string };
type Delivery = {
  id: string;
  user_id: string;
  event_id: string;
  endpoint_id: string;
  status: string;
  attempt_count: number;
  created_at: string;
  completed_at: string | null;
};
type Attempt = {
  id: string;
  attempt_number: number;
  status: string;
  response_status_code: number | null;
  duration_ms: number | null;
  started_at: string;
  finished_at: string | null;
};
type Resource = {
  id: string;
  name?: string;
  event_type?: string;
  is_active?: boolean;
  created_at: string;
};
const limit = 20;

function useReport<T>(url: string) {
  return useQuery({ queryKey: ["admin", url], queryFn: () => api<T>(url) });
}
function StatsView({ data }: { data: Stats }) {
  return (
    <Metrics
      items={{
        Users: data.users,
        Endpoints: data.endpoints,
        Events: data.events,
        Deliveries: data.deliveries,
        Succeeded: data.succeeded,
        Failed: data.failed,
        Pending: data.pending,
        Processing: data.processing,
        Retrying: data.retrying,
        "Success rate": data.success_pct == null ? "—" : data.success_pct + "%",
        "Avg. attempt": data.avg_attempt_ms == null ? "—" : data.avg_attempt_ms + " ms",
      }}
    />
  );
}
function Summary() {
  const stats = useReport<Stats>("/admin/overview");
  const days = useReport<Day[]>("/admin/analytics");
  const peak = Math.max(1, ...(days.data ?? []).map((d) => d.deliveries));
  return (
    <>
      {stats.data ? (
        <StatsView data={stats.data} />
      ) : stats.error ? (
        <ErrorBox error={stats.error} retry={() => stats.refetch()} />
      ) : (
        <Loading />
      )}
      <div className="between mb-4">
        <h3>Delivery volume · Last 30 days (UTC)</h3>
        <Link className="textlink" to="/console/admin/deliveries">
          All deliveries <ArrowRight />
        </Link>
      </div>
      {days.error ? (
        <ErrorBox error={days.error} retry={() => days.refetch()} />
      ) : !days.data ? (
        <Loading />
      ) : !days.data.length ? (
        <Empty title="No deliveries in this period" />
      ) : (
        <Table headings={["Date", "Total", "Succeeded", "Failed"]}>
          {days.data.map((d) => (
            <tr key={d.day}>
              <td>{d.day}</td>
              <td>
                {d.deliveries}
                <span className="volume" style={{ width: (d.deliveries / peak) * 120 }} />
              </td>
              <td>{d.succeeded}</td>
              <td>{d.failed}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

function Pager({
  offset,
  rows,
  change,
}: {
  offset: number;
  rows: number;
  change: (n: number) => void;
}) {
  if (!offset && rows < limit) return null;
  return (
    <div className="between my-4">
      <button className="btn" disabled={!offset} onClick={() => change(offset - limit)}>
        Previous
      </button>
      Page {offset / limit + 1}
      <button className="btn" disabled={rows < limit} onClick={() => change(offset + limit)}>
        Next
      </button>
    </div>
  );
}
function UserPanel({ user }: { user: User }) {
  const [tab, setTab] = useState("events");
  const [offset, setOffset] = useState(0);
  const url = "/admin/users/" + user.id;
  const stats = useReport<Stats>(url + "/usage");
  const items = useReport<Resource[]>(url + "/" + tab + "?limit=" + limit + "&offset=" + offset);
  return (
    <>
      <Meta
        data={{
          Email: user.email,
          Role: user.role,
          ID: user.id,
          Registered: date(user.created_at),
        }}
      />
      {stats.data ? (
        <StatsView data={stats.data} />
      ) : stats.error ? (
        <ErrorBox error={stats.error} />
      ) : (
        <Loading />
      )}
      <Link to={"/console/admin/deliveries?user=" + user.id} className="textlink mb-5">
        User deliveries <ArrowRight />
      </Link>
      <div className="flex gap-2 mb-3">
        {["events", "endpoints"].map((t) => (
          <button
            className={"btn capitalize " + (tab === t ? "dark" : "")}
            key={t}
            onClick={() => {
              setTab(t);
              setOffset(0);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {items.error ? (
        <ErrorBox error={items.error} />
      ) : !items.data ? (
        <Loading />
      ) : (
        <>
          {!items.data.length ? (
            <Empty title="No records" />
          ) : (
            items.data.map((i) => (
              <div className="resource" key={i.id}>
                <b>{i.event_type ?? i.name}</b>{" "}
                {i.name && <Status value={i.is_active ? "active" : "inactive"} />}
                <small>
                  {i.id} · {date(i.created_at)}
                </small>
              </div>
            ))
          )}
          <Pager rows={items.data.length} offset={offset} change={setOffset} />
        </>
      )}
    </>
  );
}

function Users() {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<User>();
  const users = useReport<User[]>("/admin/users?limit=" + limit + "&offset=" + offset);
  if (users.error) return <ErrorBox error={users.error} retry={() => users.refetch()} />;
  if (!users.data) return <Loading />;
  return (
    <>
      {users.data.length ? (
        <Table headings={["Account", "Role", "Registered"]}>
          {users.data.map((u) => (
            <tr key={u.id}>
              <td>
                <button className="row-link" onClick={() => setSelected(u)}>
                  {u.name}
                  <small>{u.email}</small>
                </button>
              </td>
              <td>{u.role}</td>
              <td>{date(u.created_at)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No accounts on this page" />
      )}
      <Pager offset={offset} rows={users.data.length} change={setOffset} />
      {selected && (
        <Panel title={selected.name} close={() => setSelected(undefined)}>
          <UserPanel user={selected} />
        </Panel>
      )}
    </>
  );
}
function Attempts({ job }: { job: Delivery }) {
  const [offset, setOffset] = useState(0);
  const attempts = useReport<Attempt[]>(
    "/admin/deliveries/" + job.id + "/attempts?limit=" + limit + "&offset=" + offset,
  );
  return (
    <>
      <Meta
        data={{
          Delivery: job.id,
          Event: job.event_id,
          Endpoint: job.endpoint_id,
          User: job.user_id,
          Status: <Status value={job.status} />,
          Attempts: job.attempt_count,
          Created: date(job.created_at),
          Completed: date(job.completed_at),
        }}
      />
      <h3>Execution timeline</h3>
      {attempts.error ? (
        <ErrorBox error={attempts.error} retry={() => attempts.refetch()} />
      ) : !attempts.data ? (
        <Loading />
      ) : (
        <>
          {!attempts.data.length ? (
            <Empty title="No attempts recorded" />
          ) : (
            attempts.data.map((a) => (
              <div key={a.id} className="resource">
                <div className="between">
                  <b>Attempt {a.attempt_number}</b>
                  <Status value={a.status} />
                </div>
                <Meta
                  data={{
                    Started: date(a.started_at),
                    Finished: date(a.finished_at),
                    HTTP: a.response_status_code,
                    Duration: a.duration_ms == null ? "—" : a.duration_ms + " ms",
                  }}
                />
              </div>
            ))
          )}
          <Pager offset={offset} rows={attempts.data.length} change={setOffset} />
        </>
      )}
      <p className="note">
        The admin API omits payloads, destination URLs, response bodies and error text.
      </p>
    </>
  );
}
function Deliveries() {
  const [params] = useSearchParams();
  const user = params.get("user");
  const [selected, setSelected] = useState<Delivery>();
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const filters = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) filters.set("status", status);
  if (from) filters.set("from", new Date(from).toISOString());
  if (to) filters.set("to", new Date(+new Date(to) + 86400000).toISOString());
  const jobs = useReport<Delivery[]>(
    (user ? "/admin/users/" + encodeURIComponent(user) : "/admin") + "/deliveries?" + filters,
  );
  return (
    <>
      {user && (
        <p className="note">
          User {user} · <Link to="/console/admin/deliveries">Clear account filter</Link>
        </p>
      )}
      <div className="filters" onChange={() => setOffset(0)}>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {["pending", "processing", "succeeded", "failed", "retrying"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          From (UTC)
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Through (UTC)
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {jobs.error ? (
        <ErrorBox error={jobs.error} retry={() => jobs.refetch()} />
      ) : !jobs.data ? (
        <Loading />
      ) : (
        <>
          {jobs.data.length ? (
            <Table headings={["Delivery", "Event", "Endpoint", "Status", "Attempts", "Created"]}>
              {jobs.data.map((j) => (
                <tr key={j.id}>
                  <td>
                    <button className="row-link mono" onClick={() => setSelected(j)}>
                      {short(j.id)}
                    </button>
                  </td>
                  <td>{short(j.event_id)}</td>
                  <td>{short(j.endpoint_id)}</td>
                  <td>
                    <Status value={j.status} />
                  </td>
                  <td>{j.attempt_count}</td>
                  <td>{date(j.created_at)}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty title="No matching deliveries" />
          )}
          <Pager offset={offset} rows={jobs.data.length} change={setOffset} />
        </>
      )}
      {selected && (
        <Panel title="Delivery details" close={() => setSelected(undefined)}>
          <Attempts job={selected} />
        </Panel>
      )}
    </>
  );
}

export function Admin({ path, title }: { path: string; title: string }) {
  const [params] = useSearchParams();
  const user = params.get("user");
  if (
    path === "admin/deliveries" &&
    user &&
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(user)
  )
    return (
      <Empty title="Invalid account filter">
        <Link className="textlink" to="/console/admin/deliveries">
          Clear filter
        </Link>
      </Empty>
    );
  const page =
    path === "admin" ? (
      <Summary />
    ) : path === "admin/users" ? (
      <Users />
    ) : path === "admin/deliveries" ? (
      <Deliveries />
    ) : null;
  return (
    <>
      <header className="between page-head">
        <h1>{title}</h1>
        {page && (
          <button className="btn" onClick={() => cache.invalidateQueries({ queryKey: ["admin"] })}>
            <RefreshCw />
            Refresh
          </button>
        )}
      </header>
      {page ?? (
        <Empty title={title + " is planned"}>
          <p>No monitoring API is available yet.</p>
        </Empty>
      )}
    </>
  );
}
