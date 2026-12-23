import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus, Send, CircleCheck, Clock3, CircleX, Search } from "lucide-react";
import { api, cache, type Session } from "../api";
import { records, destinations } from "../preview";
import {
  CopyButton,
  date,
  Empty,
  ErrorBox,
  Meta,
  Metrics,
  Panel,
  Payload,
  short,
  Status,
  Table,
} from "../components/ui";

type Target = { id: string; name: string; url: string; active?: boolean; created?: string };
type Entry = {
  id: string;
  deliveryId: string;
  target: Target;
  type: string;
  time: string;
  payload: unknown;
  status: string;
  finished?: string | null;
  code?: number | null;
  ms?: number | null;
};
type History = { targets: Target[]; entries: Entry[] };
const empty: History = { targets: [], entries: [] };

function Composer({
  mode,
  history,
  save,
  open,
}: {
  mode: string;
  history: History;
  save: (next: History) => void;
  open: (id: string) => void;
}) {
  const endpoint = mode === "endpoint";
  const [custom, setCustom] = useState(!history.targets.length);
  const mutation = useMutation({
    mutationFn: async (fields: FormData) => {
      if (endpoint) {
        const name = String(fields.get("name")).trim(),
          url = String(fields.get("url")).trim();
        const { endpointId } = await api<{ endpointId: string }>("/endpoints", { name, url });
        const target = { id: endpointId, name, url, created: new Date().toISOString() };
        return { id: endpointId, history: { ...history, targets: [target, ...history.targets] } };
      }
      const endpointId = String(fields.get("endpointId")).trim(),
        eventType = String(fields.get("eventType")).trim();
      let payload: unknown;
      try {
        payload = JSON.parse(String(fields.get("payload")));
      } catch {
        throw new Error("Enter valid JSON for the payload.");
      }
      const result = await api<{ id: string; deliveryId: string; status: string }>("/webhooks", {
        endpointId,
        eventType,
        payload,
      });
      const target = history.targets.find((t) => t.id === endpointId) ?? {
        id: endpointId,
        name: short(endpointId),
        url: "Unavailable",
      };
      const entry = { ...result, type: eventType, target, payload, time: new Date().toISOString() };
      return { id: entry.id, history: { ...history, entries: [entry, ...history.entries] } };
    },
    onSuccess: (result) => {
      save(result.history);
      open(result.id);
    },
    gcTime: 0,
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    mutation.mutate(new FormData(e.currentTarget));
  }
  return (
    <form onSubmit={submit}>
      {endpoint ? (
        <>
          <label>
            Endpoint name
            <input name="name" required maxLength={100} placeholder="Order service" />
          </label>
          <label>
            Destination URL
            <input
              name="url"
              type="url"
              required
              maxLength={2048}
              placeholder="https://api.example.com/webhooks"
            />
          </label>
          <p className="subtle">
            Use HTTPS or an internal service approved by your Relay operator. Avoid embedding
            secrets in the URL.
          </p>
        </>
      ) : (
        <>
          <label>
            Endpoint
            {custom ? (
              <input name="endpointId" placeholder="Paste endpoint UUID" required />
            ) : (
              <select name="endpointId">
                {history.targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </label>
          {history.targets.length > 0 && (
            <button type="button" className="textlink" onClick={() => setCustom(!custom)}>
              {custom ? "Choose a registered endpoint" : "Enter another endpoint ID"}
            </button>
          )}
          <label>
            Event type
            <input name="eventType" placeholder="order.created" required maxLength={128} />
          </label>
          <label>
            JSON payload
            <textarea name="payload" required rows={8} defaultValue={'{\n  "orderId": 721\n}'} />
          </label>
          <p className="subtle">
            This sends a real event. Relay queues it for delivery in the background.
          </p>
        </>
      )}
      <ErrorBox error={mutation.error} />
      <button className="btn dark" disabled={mutation.isPending}>
        {mutation.isPending ? "Submitting…" : endpoint ? "Register endpoint" : "Submit event"}{" "}
        <ArrowRight />
      </button>
    </form>
  );
}

function Timeline({ entry: e }: { entry: Entry }) {
  return (
    <>
      <h3>Execution timeline</h3>
      <div className="steps">
        <div>
          <CircleCheck />
          Event accepted <small>{date(e.time)}</small>
        </div>
        <div>
          <Clock3 />
          Delivery queued
        </div>
        {e.finished ? (
          <div>
            {e.status === "failed" ? <CircleX /> : <CircleCheck />}Attempt 1 · HTTP {e.code} ·{" "}
            {e.ms} ms<small>{date(e.finished)}</small>
          </div>
        ) : (
          <p className="subtle">No attempt reported.</p>
        )}
      </div>
      {e.status === "failed" && (
        <p className="error">Destination rejected event. No response body recorded.</p>
      )}
    </>
  );
}

function Activity({ entries }: { entries: Entry[] }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + i);
    const values = entries.filter((e) => new Date(e.time).toDateString() === day.toDateString());
    return { day: day.toLocaleDateString("en-US", { weekday: "short" }), count: values.length };
  });
  const peak = Math.max(1, ...days.map((d) => d.count));
  return (
    <section className="chart">
      <h3>Events · Last 7 days</h3>
      <div>
        {days.map((d) => (
          <div key={d.day}>
            <span>{d.count}</span>
            <i style={{ height: (d.count / peak) * 80 + 1 }} />
            <small>{d.day}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Workspace({
  title,
  path,
  preview,
  session,
}: {
  title: string;
  path: string;
  preview: boolean;
  session?: Session;
}) {
  const key = ["receipts", session?.sub];
  const local = useQuery({
    queryKey: key,
    queryFn: () => empty,
    initialData: empty,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const history: History = preview ? { targets: destinations, entries: records } : local.data;
  const { targets, entries } = history;
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [day, setDay] = useState("");
  const [endpoint, setEndpoint] = useState(params.get("endpoint") ?? "");
  useEffect(() => setEndpoint(params.get("endpoint") ?? ""), [params.get("endpoint")]);
  const id = params.get("id"),
    mode = params.get("new");
  const target = targets.find((t) => t.id === id);
  const entry = entries.find((e) => e.id === id || e.deliveryId === id);
  const base = preview ? "/preview" : "/console";
  const isDelivery = path === "deliveries";
  const isEndpoint = path === "endpoints";
  const overview = !path;
  const matches = entries.filter(
    (e) =>
      (!status || e.status === status) &&
      (!endpoint || e.target.id === endpoint) &&
      (!day || e.time.startsWith(day)) &&
      [e.id, e.deliveryId, e.type, e.target.name]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const count = (status: string) => entries.filter((e) => e.status === status).length;
  const done = count("succeeded") + count("failed");
  const open = (id: string) => setParams(endpoint ? { id, endpoint } : { id });
  const close = () => setParams(endpoint ? { endpoint } : {});
  const eventTable = (rows: Entry[]) =>
    rows.length ? (
      <Table
        headings={[
          isDelivery ? "Delivery" : "Event",
          "Endpoint",
          preview ? "Status" : "At submission",
          ...(isDelivery ? ["Attempts"] : []),
          "Created",
        ]}
      >
        {rows.map((e) => (
          <tr key={e.id}>
            <td>
              <button className="row-link" onClick={() => open(isDelivery ? e.deliveryId : e.id)}>
                {isDelivery ? short(e.deliveryId) : e.type}
                <small>{isDelivery ? e.type : short(e.id)}</small>
              </button>
            </td>
            <td>{e.target.name}</td>
            <td>
              <Status value={e.status} />
            </td>
            {isDelivery && <td>{preview ? (e.finished ? 1 : 0) : "—"}</td>}
            <td>{date(e.time)}</td>
          </tr>
        ))}
      </Table>
    ) : (
      <Empty title={entries.length ? "No matching records" : "No events since page load"}>
        {entries.length ? (
          <button
            className="textlink"
            onClick={() => {
              setSearch("");
              setDay("");
              setStatus("");
              setEndpoint("");
            }}
          >
            Clear filters
          </button>
        ) : (
          <Link className="textlink" to="/console/events?new=event">
            Submit an event <ArrowRight />
          </Link>
        )}
      </Empty>
    );

  if (path === "keys")
    return (
      <>
        <h1>{title}</h1>
        <Empty title="API keys are planned">
          <p>
            Relay currently accepts bearer access tokens. Key creation and revocation are
            unavailable.
          </p>
          <Link className="textlink" to="/docs">
            Read the quickstart
          </Link>
        </Empty>
      </>
    );
  if (path === "settings")
    return (
      <>
        <h1>{title}</h1>
        <Meta
          data={{
            "Account ID": session?.sub ?? "Sample workspace",
            Role: session?.role ?? "Preview",
            "Access token expires": session
              ? date(new Date(session.exp * 1000).toISOString())
              : "—",
          }}
        />
        <p className="subtle">Account editing is not available yet.</p>
      </>
    );
  return (
    <>
      <header className="between page-head">
        <h1>{title}</h1>
        {!preview && (
          <button
            className="btn dark"
            onClick={() => setParams({ new: isEndpoint ? "endpoint" : "event" })}
          >
            {isEndpoint ? <Plus /> : <Send />}
            {isEndpoint ? "New endpoint" : "Send event"}
          </button>
        )}
      </header>
      {!preview && (
        <div className="note">
          Since the last page load ·{" "}
          {isEndpoint
            ? "Save your endpoint IDs. Listing and editing saved endpoints isn’t available yet."
            : "Only submission receipts are available. Status reflects acceptance time, not the final outcome."}{" "}
          <Link to={path ? "/preview/" + path : "/preview"}>View sample history</Link>
        </div>
      )}
      {overview && (
        <>
          <Metrics
            items={
              preview
                ? {
                    Events: entries.length,
                    Succeeded: count("succeeded"),
                    Failed: count("failed"),
                    Pending: count("pending"),
                    "Success rate": done
                      ? Math.round((count("succeeded") / done) * 100) + "%"
                      : "—",
                  }
                : { "Events accepted": entries.length, "Endpoints registered": targets.length }
            }
          />
          {entries.length > 0 && <Activity entries={entries} />}
          <div className="between mb-4">
            <h3>Recent events</h3>
            <Link className="textlink" to={base + "/events"}>
              View events <ArrowRight />
            </Link>
          </div>
          {eventTable(entries.slice(0, 6))}
        </>
      )}
      {isEndpoint &&
        (targets.length ? (
          <Table headings={["Name", "Destination", preview ? "Status" : "Registered"]}>
            {targets.map((t) => (
              <tr key={t.id}>
                <td>
                  <button className="row-link" onClick={() => open(t.id)}>
                    {t.name}
                    <small>{short(t.id)}</small>
                  </button>
                </td>
                <td>{t.url}</td>
                <td>
                  {preview ? <Status value={t.active ? "active" : "inactive"} /> : date(t.created)}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty title="No endpoints registered since page load">
            <p>Register a destination to get the endpoint ID for your first event.</p>
          </Empty>
        ))}
      {(isDelivery || path === "events") && (
        <>
          <div className="filters">
            <label className="search">
              <Search />
              <input
                aria-label="Search records"
                placeholder="Search ID, type or endpoint"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            {preview && (
              <select
                aria-label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {["succeeded", "failed", "pending"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
            <select
              aria-label="Endpoint"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
            >
              <option value="">All endpoints</option>
              {Array.from(
                new Map(
                  [...targets, ...entries.map((e) => e.target)].map((t) => [t.id, t]),
                ).values(),
              ).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <label>
              UTC date
              <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </label>
          </div>
          {eventTable(matches)}
        </>
      )}
      {mode && !preview && (
        <Panel title={mode === "endpoint" ? "Register endpoint" : "Send event"} close={close}>
          <Composer
            mode={mode}
            history={history}
            save={(next) => cache.setQueryData(key, next)}
            open={open}
          />
        </Panel>
      )}
      {target && (
        <Panel title={target.name} close={close}>
          <Meta
            data={{
              "Endpoint ID": (
                <>
                  {target.id}
                  <CopyButton text={target.id} />
                </>
              ),
              Destination: target.url,
              ...(preview
                ? { Status: target.active ? "Active" : "Inactive" }
                : { Registered: date(target.created) }),
            }}
          />
          <Link to={base + "/deliveries?endpoint=" + target.id} className="textlink">
            View associated deliveries <ArrowRight />
          </Link>
          <p className="note">
            Endpoint editing and activation controls are not supported by the API yet.
          </p>
        </Panel>
      )}
      {entry && (
        <Panel title={isDelivery ? "Delivery details" : entry.type} close={close}>
          <Meta
            data={{
              "Event ID": (
                <>
                  {entry.id}
                  <CopyButton text={entry.id} />
                </>
              ),
              "Event type": entry.type,
              Delivery: (
                <Link className="textlink" to={base + "/deliveries?id=" + entry.deliveryId}>
                  {entry.deliveryId}
                </Link>
              ),
              [preview ? "Status" : "At submission"]: <Status value={entry.status} />,
              Endpoint: entry.target.name,
              Destination: entry.target.url,
              Created: date(entry.time),
              ...(preview
                ? {
                    Completed: date(entry.finished),
                    "Next attempt": entry.status === "pending" ? date(entry.time) : "—",
                  }
                : {}),
            }}
          />
          {preview ? (
            <Timeline entry={entry} />
          ) : (
            <p className="note">
              Accepted for background delivery. The API doesn't expose your attempt history yet.
            </p>
          )}
          <Payload data={entry.payload} />
        </Panel>
      )}
    </>
  );
}
