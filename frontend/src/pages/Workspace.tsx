import { RouteDiagram, IncomingAddress, WebhookExchange } from "../components/WebhookExchange";
import { Insights } from "./Insights";
import { useRefresh } from "./Account";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus, Webhook, CircleCheck, Clock3, CircleX, Search } from "lucide-react";
import { api, cache, type Session } from "../api";
import { records, destinations } from "../preview";
import {
  CopyButton,
  date,
  Empty,
  ErrorBox,
  Meta,
  Loading,
  Panel,
  Payload,
  short,
  Status,
  Table,
} from "../components/ui";

type Target = {
  incomingUrl?: string;
  sandbox?: boolean;
  retries?: boolean;
  id: string;
  name: string;
  url: string;
  active?: boolean;
  created?: string;
};
type Attempt = {
  number: number;
  started: string;
  finished: string | null;
  code: number | null;
  ms: number | null;
  status: string;
  error?: string | null;
};
const sourceNames: Record<string, string> = {
  webhook: "Incoming URL",
  api: "API",
  playground: "Playground",
  unknown: "Unknown",
};
type Entry = {
  origin: string;
  nextAttempt?: string | null;
  history?: Attempt[] | null;
  id: string;
  deliveryId: string;
  target: Target;
  type: string;
  time: string;
  payload: unknown;
  status: string;
  error?: string | null;
  attempts?: number;
  finished?: string | null;
  code?: number | null;
  ms?: number | null;
};
export type History = { targets: Target[]; entries: Entry[] };
const empty: History = { targets: [], entries: [] };

function EndpointForm({ preview, save }: { preview: boolean; save: (target: Target) => void }) {
  const mutation = useMutation({
    mutationFn: async (fields: FormData) => {
      const name = String(fields.get("name")).trim(),
        url = String(fields.get("url")).trim();
      if (!name) throw new Error("Enter a name for your service.");
      if (!/^https?:\/\//i.test(url)) throw new Error("Enter an HTTPS URL for your service.");
      if (preview) {
        const id = crypto.randomUUID();
        return { id, name, url, active: true, incomingUrl: "https://relay.example/in/" + id };
      }
      const result = await api<{
        endpointId: string;
        incomingUrl: string;
        url: string;
        sandbox: boolean;
      }>("/endpoints", { name, url });
      return {
        id: result.endpointId,
        name,
        url: result.url,
        active: true,
        incomingUrl: result.incomingUrl,
        sandbox: result.sandbox,
        created: new Date().toISOString(),
      };
    },
    onSuccess: save,
    gcTime: 0,
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    mutation.mutate(new FormData(e.currentTarget));
  }
  return (
    <form onSubmit={submit}>
      <p className="subtle">
        Enter the address where your application accepts webhook POST requests. Relay will generate
        a separate incoming URL for your sender.
      </p>
      <label>
        Endpoint name
        <input name="name" required maxLength={100} placeholder="Billing service" />
      </label>
      <label>
        Your service URL
        <input
          name="url"
          type="url"
          required
          maxLength={2048}
          placeholder="https://api.yourapp.com/webhooks"
        />
      </label>
      <small>
        {preview
          ? "Preview only. This example stays in this session and sends no traffic."
          : "Use HTTPS for public services. Keep credentials out of the URL."}
      </small>
      <ErrorBox error={mutation.error} />
      <button className="btn dark" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Registering…"
          : preview
            ? "Create example endpoint"
            : "Register endpoint"}
        <ArrowRight />
      </button>
    </form>
  );
}

function Timeline({ entry: e }: { entry: Entry }) {
  const attempts = e.history ?? [];
  return (
    <>
      <h3>Delivery timeline</h3>
      <div className="steps mb-4">
        <div>
          <CircleCheck />
          Event received<small>{date(e.time)}</small>
        </div>
        {attempts.map((a, i) => {
          const prev = attempts[i - 1]?.finished;
          return (
            <div key={a.number}>
              {a.status === "failed" ? (
                <CircleX />
              ) : a.status === "succeeded" ? (
                <CircleCheck />
              ) : (
                <Clock3 />
              )}
              <span>
                Attempt {a.number} ·{" "}
                {a.code ? "HTTP " + a.code : a.finished ? "No response" : "In progress"}
                {a.ms != null ? " · " + a.ms + " ms" : ""}
                {prev && (
                  <small className="block">
                    Waited {((Date.parse(a.started) - Date.parse(prev)) / 1000).toFixed(1)}s
                  </small>
                )}
              </span>
              <small>{date(a.started)}</small>
            </div>
          );
        })}
        {!e.finished && (
          <div>
            <Clock3 />
            {e.status === "retrying"
              ? "Retry scheduled"
              : e.status === "processing"
                ? "Processing"
                : "Queued"}
            <small>{date(e.nextAttempt)}</small>
          </div>
        )}
      </div>
      {e.status === "failed" && (
        <p className="error mb-4">{e.error ?? "Destination rejected event."}</p>
      )}
    </>
  );
}

function IncomingSetup({ targets, base }: { targets: Target[]; base: string }) {
  const [id, setId] = useState("");
  const target =
    targets.find((t) => t.id === id) ?? targets.find((t) => t.active !== false) ?? targets[0];
  if (!target) return null;
  return (
    <section className="surface pile">
      {targets.length > 1 ? (
        <label>
          Forward to
          <select aria-label="Forward to" value={target.id} onChange={(e) => setId(e.target.value)}>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.active === false ? " (paused)" : ""}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <h3>Forward to {target.name}</h3>
      )}
      <code className="address">{target.url}</code>
      {target.active === false ? (
        <p>Resume this endpoint before sending events.</p>
      ) : target.incomingUrl ? (
        <>
          <p>
            Copy this incoming URL into your sender’s webhook settings. Relay forwards each JSON
            POST to the destination above.
          </p>
          <IncomingAddress url={target.incomingUrl} preview={base === "/preview"} />
          <WebhookExchange destination={target.url} />
        </>
      ) : (
        <small>Register an endpoint to get a private incoming URL.</small>
      )}
      <Link className="textlink" to={base + "/endpoints?id=" + target.id}>
        View endpoint <ArrowRight />
      </Link>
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
  const uid = preview ? "demo" : session!.sub;
  const interval = useRefresh(uid);
  const key = ["workspace", uid];
  const local = useQuery<History>({
    queryKey: key,
    queryFn: () => api<History>("/endpoints"),
    enabled: !preview && !!session,
    refetchInterval: +interval || false,
    initialData: preview
      ? () => ({
          targets: destinations.map((t) => ({
            ...t,
            incomingUrl: "https://relay.example/in/" + t.id,
          })),
          entries: records,
        })
      : undefined,
    staleTime: 0,
    gcTime: Infinity,
  });
  const { targets: allTargets, entries } = local.data ?? empty;
  const targets = allTargets.filter((t) => !t.sandbox);
  const tests = allTargets.filter((t) => t.sandbox);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");
  const [day, setDay] = useState("");
  const [endpoint, setEndpoint] = useState(params.get("endpoint") ?? "");
  useEffect(() => setEndpoint(params.get("endpoint") ?? ""), [params.get("endpoint")]);
  const id = params.get("id"),
    mode = params.get("new");
  const target = allTargets.find((t) => t.id === id);
  const entry = entries.find((e) => e.id === id || e.deliveryId === id);
  const base = preview ? "/preview" : "/console";
  const isDelivery = path === "deliveries";
  const isEndpoint = path === "endpoints";
  const overview = !path;
  const matches = entries.filter(
    (e) =>
      (!source || e.origin === source) &&
      (!status || e.status === status) &&
      (!endpoint || e.target.id === endpoint) &&
      (!day || e.time.startsWith(day)) &&
      [e.id, e.deliveryId, e.type, e.target.name]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const open = (id: string) => setParams(endpoint ? { id, endpoint } : { id });
  const close = () => setParams(endpoint ? { endpoint } : {});
  const eventTable = (rows: Entry[]) =>
    rows.length ? (
      <Table
        headings={[
          isDelivery ? "Delivery" : "Event",
          ...(!isDelivery ? ["Source"] : []),
          "Endpoint",
          "Status",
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
            {!isDelivery && <td>{sourceNames[e.origin]}</td>}
            <td>{e.target.name}</td>
            <td>
              <Status value={e.status} />
            </td>
            {isDelivery && <td>{e.attempts ?? (e.finished ? 1 : 0)}</td>}
            <td>{date(e.time)}</td>
          </tr>
        ))}
      </Table>
    ) : (
      <Empty title={entries.length ? "No matching records" : "No events yet"}>
        {entries.length ? (
          <button
            className="textlink"
            onClick={() => {
              setSource("");
              setSearch("");
              setDay("");
              setStatus("");
              setEndpoint("");
            }}
          >
            Clear filters
          </button>
        ) : (
          <Link
            className="textlink"
            to={targets.length ? base + "/events?new=source" : base + "/endpoints?new=endpoint"}
          >
            {targets.length ? "Get incoming URL" : "Connect your first endpoint"} <ArrowRight />
          </Link>
        )}
      </Empty>
    );

  if (!preview && local.isLoading) return <Loading />;
  return (
    <>
      <header className="between page-head">
        <div>
          <h1>{title}</h1>
          {isEndpoint && (
            <p>Register your service here. Give the generated Relay URL to the sender.</p>
          )}
          {path === "events" && <p>Incoming webhooks and test submissions, in order of receipt.</p>}
        </div>
        {preview && isEndpoint && (
          <button className="btn dark" onClick={() => setParams({ new: "endpoint" })}>
            <Plus />
            New endpoint
          </button>
        )}
        {preview && path === "events" && (
          <button className="btn" onClick={() => setParams({ new: "source" })}>
            Incoming URL
          </button>
        )}
        {!preview &&
          (isEndpoint || !targets.length ? (
            <button className="btn dark" onClick={() => setParams({ new: "endpoint" })}>
              <Plus />
              New endpoint
            </button>
          ) : isDelivery ? (
            <Link to={base + "/insights"} className="btn">
              View insights
            </Link>
          ) : (
            <button className="btn dark" onClick={() => setParams({ new: "source" })}>
              <Webhook />
              Incoming URL
            </button>
          ))}
      </header>
      {!preview && (
        <>
          <ErrorBox error={local.error} />
          <div className={"live-strip" + (local.error ? " offline" : "")}>
            <span>
              {local.error
                ? "Updates paused"
                : local.isFetching
                  ? "Syncing…"
                  : isEndpoint
                    ? "Saved destinations"
                    : "Latest 50 events · " +
                      (+interval ? "Refresh every " + +interval / 1000 + "s" : "Manual refresh")}
            </span>
            <button
              className="textlink"
              disabled={local.isFetching}
              onClick={() => {
                void local.refetch();
                void cache.invalidateQueries({ queryKey: ["insights", uid] });
              }}
            >
              Refresh
            </button>
          </div>
        </>
      )}
      {overview && (
        <>
          <Insights compact preview={preview} uid={uid} />
          <Link
            to={base + (targets.length ? "/events?new=source" : "/endpoints?new=endpoint")}
            className="launch-lab"
          >
            <div>
              <b>Receive webhooks from your services</b>
              <p>Connect an incoming URL and follow delivery to your destination.</p>
            </div>
            <ArrowRight />
          </Link>
          <div className="between mb-4">
            <h3>Recent events</h3>
            <Link className="textlink" to={base + "/events"}>
              View events <ArrowRight />
            </Link>
          </div>
          {eventTable(entries.slice(0, 6))}
        </>
      )}
      {isEndpoint && (
        <>
          <RouteDiagram />
          {targets.length ? (
            <div className="destination-list">
              {targets.map((t) => (
                <article key={t.id} className="surface destination-card">
                  <div className="between">
                    <button className="row-link" onClick={() => open(t.id)}>
                      {t.name}
                    </button>
                    <Status value={t.active ? "active" : "inactive"} />
                  </div>
                  <div className="url-pair">
                    <div>
                      <small>Your service URL</small>
                      <code>{t.url}</code>
                    </div>
                    <div>
                      <small>Relay incoming URL · Give this to the sender</small>
                      {t.incomingUrl && (
                        <div className="between">
                          <code>{t.incomingUrl.replace(/(\/in\/).+(.{6})$/, "$1••••$2")}</code>
                          <CopyButton text={t.incomingUrl} label="Copy incoming URL" />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="between">
                    <button className="textlink" onClick={() => open(t.id)}>
                      Setup & response <ArrowRight />
                    </button>
                    <Link className="textlink" to={base + "/deliveries?endpoint=" + t.id}>
                      Deliveries
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="Register your first service">
              <p>
                Start with your application's webhook URL. Relay generates a unique incoming URL for
                this destination.
              </p>
              <button className="btn" onClick={() => setParams({ new: "endpoint" })}>
                Register service
              </button>
            </Empty>
          )}
          <p className="note">
            {tests.length
              ? tests.length +
                " saved " +
                (tests.length === 1 ? "test receiver is" : "test receivers are") +
                " in the Playground. "
              : "Need a receiver for testing? "}
            <Link className="textlink" to={base + "/playground"}>
              Open Playground <ArrowRight />
            </Link>
          </p>
        </>
      )}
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
            {!isDelivery && (
              <select
                aria-label="Source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="">All sources</option>
                {Object.entries(sourceNames).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            )}
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {["succeeded", "failed", "pending", "processing", "retrying"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Endpoint"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
            >
              <option value="">All endpoints</option>
              {Array.from(
                new Map(
                  [...allTargets, ...entries.map((e) => e.target)].map((t) => [t.id, t]),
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
      {mode === "source" && targets.length > 0 && (
        <Panel title="Incoming URL" close={close}>
          <IncomingSetup targets={targets} base={base} />
        </Panel>
      )}
      {mode === "endpoint" && (
        <Panel title="Register endpoint" close={close}>
          <EndpointForm
            preview={preview}
            save={(created) => {
              cache.setQueryData<History>(key, (old) => ({
                ...(old ?? empty),
                targets: [created, ...(old?.targets ?? []).filter((t) => t.id !== created.id)],
              }));
              open(created.id);
            }}
          />
        </Panel>
      )}
      {target && (
        <Panel title={target.name} close={close}>
          <div className="service-destination">
            <small>{target.sandbox ? "Playground test receiver" : "Your service URL"}</small>
            <code>{target.url}</code>
          </div>
          {target.incomingUrl && (
            <section className="incoming-card">
              <h3>Relay incoming URL</h3>
              <p>
                {target.active === false
                  ? "This endpoint is paused. Resume it to accept incoming requests."
                  : "Paste this into your sender’s webhook settings. Anyone with the link can trigger a delivery."}
              </p>
              <IncomingAddress url={target.incomingUrl} preview={preview} />
              <details>
                <summary>Test with curl</summary>
                <pre>{`curl -H 'Content-Type: application/json' -d '{"type":"order.created","orderId":721}' '${target.incomingUrl}'`}</pre>
              </details>
            </section>
          )}
          <WebhookExchange destination={target.url} />
          <Meta
            data={{
              "Endpoint ID": (
                <>
                  {target.id}
                  <CopyButton text={target.id} />
                </>
              ),
              "5xx retries": target.retries ? "Enabled" : "Off",
              ...(preview
                ? { Status: target.active ? "Active" : "Inactive" }
                : { Registered: date(target.created) }),
            }}
          />
          <Link to={base + "/deliveries?endpoint=" + target.id} className="textlink">
            View associated deliveries <ArrowRight />
          </Link>
          {!preview && <EndpointActions key={target.id} target={target} uid={uid} />}
          {target.active !== false && (
            <div className="mt-4">
              <Link className="btn" to={base + "/playground?endpoint=" + target.id}>
                {preview ? "Try sandbox" : "Test in playground"}
              </Link>
            </div>
          )}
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
              Source: sourceNames[entry.origin],
              Delivery: (
                <Link className="textlink" to={base + "/deliveries?id=" + entry.deliveryId}>
                  {entry.deliveryId}
                </Link>
              ),
              Status: <Status value={entry.status} />,
              Endpoint: entry.target.name,
              Destination: entry.target.url,
              Created: date(entry.time),
              Completed: date(entry.finished),
            }}
          />
          <Timeline entry={entry} />
          <Link className="btn mb-4" to={base + "/playground?copy=" + entry.id}>
            Open in playground
          </Link>
          <Payload data={entry.payload} />
        </Panel>
      )}
    </>
  );
}

type Action = "enable retries" | "disable retries" | "pause" | "resume" | "rotate";
function EndpointActions({ target, uid }: { target: Target; uid: string }) {
  const [action, setAction] = useState<Action>();
  const key = ["workspace", uid];
  const update = useMutation({
    mutationFn: async (action: Action) => {
      const data = await api<Pick<Target, "incomingUrl" | "active" | "retries">>(
        "/endpoints/manage",
        {
          id: target.id,
          action,
        },
      );
      await cache.cancelQueries({ queryKey: key });
      cache.setQueryData<History>(
        key,
        (old) =>
          old && {
            ...old,
            targets: old.targets.map((t) => (t.id === target.id ? { ...t, ...data } : t)),
          },
      );
      setAction(undefined);
      return action;
    },
  });
  return (
    <section className="pile mt-4">
      <ErrorBox error={update.error} />
      {action ? (
        <div className="surface pile">
          <p>
            {action === "enable retries"
              ? "Retry HTTP 5xx failures after 10 and 30 seconds, up to three attempts total. Only enable this if your destination can safely handle duplicate events."
              : action === "disable retries"
                ? "Stop scheduling additional retries. Any already scheduled attempt can still run."
                : action === "rotate"
                  ? "The current URL will stop working immediately. Update every sender with the new URL."
                  : action === "pause"
                    ? "Relay will reject new events. Queued deliveries may fail while paused."
                    : "This endpoint will start accepting events again."}
          </p>
          <div className="actions">
            <button
              className="btn dark"
              disabled={update.isPending}
              onClick={() => update.mutate(action)}
            >
              Confirm {action}
            </button>
            <button
              className="btn"
              disabled={update.isPending}
              onClick={() => setAction(undefined)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="actions">
            <button
              className="btn"
              onClick={() => setAction(target.retries ? "disable retries" : "enable retries")}
            >
              {target.retries ? "Disable retries" : "Enable retries"}
            </button>
            <button className="btn" onClick={() => setAction("rotate")}>
              Rotate URL
            </button>
            <button className="btn" onClick={() => setAction(target.active ? "pause" : "resume")}>
              {target.active ? "Pause" : "Resume"} endpoint
            </button>
          </div>
          {update.isSuccess && (
            <small role="status">
              {update.data.includes("retries")
                ? target.retries
                  ? "Retries enabled"
                  : "Retries disabled"
                : update.data === "rotate"
                  ? "New URL ready to copy"
                  : target.active
                    ? "Endpoint active"
                    : "Endpoint paused"}
            </small>
          )}
        </>
      )}
    </section>
  );
}
