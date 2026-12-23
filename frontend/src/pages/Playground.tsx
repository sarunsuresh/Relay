import { records, destinations } from "../preview";
import { useState, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Braces, FlaskConical, RotateCcw, Send } from "lucide-react";
import { api, cache } from "../api";
import { ErrorBox, Meta, Panel, Payload, Status, short, Loading } from "../components/ui";
import type { History } from "./Workspace";
import type { Context } from "./Account";

const samples = [
  {
    type: "order.created",
    payload: {
      orderId: "ord_721",
      total: 4900,
      currency: "USD",
      items: [{ sku: "keyboard", quantity: 1 }],
    },
  },
  { type: "payment.succeeded", payload: { paymentId: "pay_128", amount: 3500, currency: "INR" } },
  { type: "customer.updated", payload: { customerId: "cus_319", plan: "pro", active: true } },
];
type Draft = { eventType: string; payload: unknown; endpointId: string };
type Result = {
  request: Draft;
  label: string;
  code: number;
  ms: number;
  response: unknown;
  deliveryId?: string;
};
function format(value: unknown) {
  return JSON.stringify(value, null, 2);
}

export function Playground({ preview, uid }: Context) {
  const [params] = useSearchParams();
  const data = useQuery({
    queryKey: ["workspace", uid],
    queryFn: () => api<History>("/endpoints"),
    enabled: !preview,
  });
  if (!preview && !data.data)
    return data.isLoading ? (
      <Loading />
    ) : (
      <ErrorBox error={data.error} retry={() => data.refetch()} />
    );
  const history = preview ? { entries: records, targets: destinations } : data.data;
  const copy = history?.entries.find((e) => e.id === params.get("copy"));
  return (
    <Lab
      key={params.toString()}
      uid={uid}
      preview={preview}
      history={preview ? undefined : history}
      initial={{
        eventType: copy?.type ?? samples[0].type,
        payload: copy ? copy.payload : samples[0].payload,
        endpointId: copy?.target.id ?? params.get("endpoint") ?? "",
      }}
    />
  );
}
function Lab({ initial, history, preview, uid }: Context & { history?: History; initial: Draft }) {
  const targets = history?.targets.filter((t) => t.active !== false) ?? [];
  const [receiver, setReceiver] = useState("200");
  const createTest = useMutation({
    mutationFn: () =>
      api<{ endpointId: string }>("/endpoints", {
        name: "Test receiver · HTTP " + receiver,
        receiver,
      }),
    onSuccess: async ({ endpointId }) => {
      await cache.invalidateQueries({ queryKey: ["workspace", uid] });
      setDestination(endpointId);
    },
  });
  const [destination, setDestination] = useState(
    targets.some((t) => t.id === initial.endpointId) ? initial.endpointId : "",
  );
  const [status, setStatus] = useState(200);
  const [type, setType] = useState(initial.eventType);
  const [body, setBody] = useState(format(initial.payload));
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<Draft>();
  const responsePanel = useRef<HTMLElement>(null);
  const [result, setResult] = useState<Result>();
  const [runs, setRuns] = useState<Result[]>([]);
  const target = targets.find((t) => t.id === destination);
  const send = useMutation({
    mutationFn: async (request: Draft): Promise<Result> => {
      const start = performance.now();
      if (request.endpointId) {
        const response = await api<{ deliveryId: string }>("/webhooks/test", request);
        return {
          request,
          response,
          deliveryId: response.deliveryId,
          label: target!.name,
          code: 202,
          ms: Math.round(performance.now() - start),
        };
      }
      const res = await fetch("/playground/echo", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, eventType: request.eventType, payload: request.payload }),
      });
      const response = await res.json().catch(() => null);
      if (!response?.requestId || !response?.receivedAt)
        throw new Error(response?.error ?? "Receiver unavailable. Try again later.");
      return {
        request,
        response,
        label: "Relay echo",
        code: res.status,
        ms: Math.round(performance.now() - start),
      };
    },
    onSuccess: (r) => {
      setResult(r);
      if (matchMedia("(max-width:1050px)").matches)
        responsePanel.current?.scrollIntoView({ block: "start" });
      setRuns((prev) => [r, ...prev].slice(0, 6));
      if (r.deliveryId)
        for (const name of ["workspace", "insights"])
          void cache.invalidateQueries({ queryKey: [name, uid] });
    },
  });
  const delivery = useQuery({
    queryKey: ["testDelivery", uid, result?.deliveryId],
    enabled: !!result?.deliveryId,
    queryFn: () =>
      api<{ status: string; code: number | null; ms: number | null; error: string | null }>(
        "/account/deliveries/" + result!.deliveryId,
      ),
    refetchInterval: (q) =>
      q.state.error || ["succeeded", "failed"].includes(q.state.data?.status ?? "") ? false : 2000,
  });
  function parse() {
    const payload = JSON.parse(body);
    if (new TextEncoder().encode(body).length > 98000) throw new RangeError();
    return payload;
  }
  function prepare(run: boolean) {
    setError("");
    try {
      const payload = parse();
      if (!run) {
        setBody(format(payload));
        return;
      }
      if (!type.trim()) return setError("Enter an event type.");
      if (destination && !target) return setError("Choose an active endpoint.");
      const request = { eventType: type.trim(), payload, endpointId: destination };
      setResult(undefined);
      if (destination) setConfirm(request);
      else send.mutate(request);
    } catch (e) {
      setError(
        e instanceof RangeError
          ? "Keep the JSON under 98 KB."
          : "Invalid JSON. Check quotes, brackets and trailing commas.",
      );
    }
  }
  return (
    <>
      <header className="page-head">
        <h1>Playground</h1>
        <p>Try a payload with Relay’s built-in receiver or send it to a saved endpoint.</p>
      </header>
      {!preview && (
        <details className="surface test-receivers">
          <summary>
            Test receivers · {history?.targets.filter((t) => t.sandbox).length ?? 0} saved
          </summary>
          <div className="pile mt-4">
            <p>
              Use a test receiver to exercise Relay’s queue without contacting a real service. You
              can copy its incoming URL or simulate a failure.
            </p>
            <div className="actions">
              <select
                aria-label="Test receiver status"
                value={receiver}
                onChange={(e) => setReceiver(e.target.value)}
              >
                <option value="200">200 · OK</option>
                <option value="422">422 · Validation error</option>
                <option value="503">503 · Service unavailable</option>
              </select>
              <button
                type="button"
                className="btn"
                disabled={createTest.isPending}
                onClick={() => createTest.mutate()}
              >
                Create test receiver
              </button>
            </div>
            <ErrorBox error={createTest.error} />
            {history?.targets
              .filter((t) => t.sandbox)
              .map((t) => (
                <div key={t.id} className="between">
                  <span>
                    {t.name}
                    {t.active === false ? " · Paused" : ""}
                  </span>
                  <Link to={"/console/endpoints?id=" + t.id} className="textlink">
                    Setup & response →
                  </Link>
                </div>
              ))}
          </div>
        </details>
      )}
      <div className="pair lab">
        <form
          className="surface pile"
          onSubmit={(e) => {
            e.preventDefault();
            prepare(true);
          }}
        >
          <h3>
            <Braces /> Request
          </h3>
          <label>
            Destination
            <select value={destination} onChange={(e) => setDestination(e.target.value)}>
              <option value="">Relay echo · Sandbox</option>
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.sandbox ? "Test" : "Live"} · {t.name}
                </option>
              ))}
            </select>
          </label>
          {target ? (
            <p className="address">{target.url}</p>
          ) : (
            <>
              <label>
                Receiver response
                <select value={status} onChange={(e) => setStatus(Number(e.target.value))}>
                  <option value="200">200 · OK</option>
                  <option value="422">422 · Validation error</option>
                  <option value="503">503 · Service unavailable</option>
                </select>
              </label>
              <p>
                Echo returns your JSON without saving or forwarding it. Use sample data only.{" "}
                {!targets.length && (
                  <Link
                    className="textlink"
                    to={preview ? "/register" : "/console/endpoints?new=endpoint"}
                  >
                    {preview ? "Sign up to send live events" : "Add a live endpoint"} →
                  </Link>
                )}
              </p>
            </>
          )}
          <div className="actions presets">
            {samples.map((sample) => (
              <button
                type="button"
                key={sample.type}
                onClick={() => {
                  setType(sample.type);
                  setBody(format(sample.payload));
                  setError("");
                }}
              >
                {sample.type.split(".")[0]}
              </button>
            ))}
          </div>
          <label>
            Event type
            <input
              value={type}
              onChange={(e) => setType(e.target.value)}
              maxLength={128}
              required
            />
          </label>
          <div>
            <div className="between mb-2">
              <label htmlFor="json">JSON payload</label>
              <button className="textlink" type="button" onClick={() => prepare(false)}>
                Format JSON
              </button>
            </div>
            <textarea
              id="json"
              spellCheck={false}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setError("");
              }}
              rows={10}
              required
            />
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <ErrorBox error={send.error} />
          <button className="btn accent" disabled={send.isPending}>
            <Send />
            {send.isPending ? "Sending…" : target ? "Review live event" : "Send test"}
          </button>
        </form>
        <div className="pile">
          <section ref={responsePanel} className="surface pile response" aria-live="polite">
            <h3>
              <FlaskConical /> Response
            </h3>
            {send.isPending ? (
              <Loading />
            ) : result ? (
              <>
                <div className="between">
                  <span className={"result-code " + (result.code >= 400 ? "bad" : "")}>
                    HTTP {result.code}
                  </span>
                  <span className="mono">{result.ms} ms</span>
                </div>
                <p>
                  {result.label} · {result.request.eventType}
                </p>
                {result.deliveryId && (
                  <>
                    <ErrorBox error={delivery.error} retry={() => delivery.refetch()} />
                    <Meta
                      data={{
                        Delivery: <Status value={delivery.data?.status ?? "pending"} />,
                        "Endpoint HTTP": delivery.data?.code,
                        Duration: delivery.data?.ms != null ? delivery.data.ms + " ms" : "—",
                        ...(delivery.data?.error ? { Reason: delivery.data.error } : {}),
                      }}
                    />
                    <Link className="textlink" to={"/console/deliveries?id=" + result.deliveryId}>
                      View delivery {short(result.deliveryId)} →
                    </Link>
                  </>
                )}
                <Payload data={result.response} />
              </>
            ) : (
              <div className="wait">
                <FlaskConical />
                <b>Ready for a request</b>
                <p>Choose a template, edit the JSON and send it to inspect the response here.</p>
              </div>
            )}
          </section>
          {runs.length > 0 && (
            <section className="surface pile">
              <h3>Recent requests</h3>
              {runs.map((run, i) => (
                <button
                  key={i}
                  className="between run"
                  onClick={() => {
                    setResult(run);
                    setBody(format(run.request.payload));
                    setDestination(run.request.endpointId);
                    setType(run.request.eventType);
                    setError("");
                    if (!run.deliveryId) setStatus(run.code);
                  }}
                >
                  <span>
                    <RotateCcw />
                    {run.request.eventType}
                  </span>
                  <small>
                    {run.code} · {run.label}
                  </small>
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
      {confirm && (
        <Panel title="Send a live event?" close={() => setConfirm(undefined)}>
          <div className="pile">
            <p>
              This creates a new delivery to {target?.url}. It may trigger real actions at this
              destination.
            </p>
            <b>{confirm.eventType}</b>
            <Payload data={confirm.payload} />
            <div className="actions">
              <button
                className="btn accent"
                onClick={() => {
                  setConfirm(undefined);
                  send.mutate(confirm);
                }}
              >
                Send live event
              </button>
              <button className="btn" onClick={() => setConfirm(undefined)}>
                Cancel
              </button>
            </div>
          </div>
        </Panel>
      )}
    </>
  );
}
