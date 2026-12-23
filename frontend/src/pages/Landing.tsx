import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Menu,
  X,
  PanelsTopLeft,
  Route,
  Activity,
  Braces,
  Send,
  Webhook,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Logo, CopyButton, Status } from "../components/ui";
import { Diagram } from "../components/Diagram";
import { destinations, records } from "../preview";

const example = `curl -X POST http://127.0.0.1:3000/webhooks \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "endpointId": "YOUR_ENDPOINT_UUID",
    "eventType": "order.created",
    "payload": { "orderId": 721, "amount": 4900 }
  }'`;

function Header() {
  const [open, set] = useState(false);
  return (
    <header className="nav">
      <div className="wrap between">
        <Logo />
        <nav className={open ? "expanded" : ""} onClick={() => set(false)}>
          <a href="/#product">Product</a>
          <a href="/#how">How it works</a>
          <Link to="/docs">Documentation</Link>
        </nav>
        <div className="flex gap-5 items-center">
          <Link to="/login" className="sign">
            Sign in
          </Link>
          <Link to="/register" className="btn dark">
            Get started <ArrowUpRight />
          </Link>
          <button
            aria-label="Menu"
            aria-expanded={open}
            className="iconbtn mobile"
            onClick={() => set(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
function Footer() {
  return (
    <footer className="wrap between">
      <Logo />
      <div className="flex gap-6">
        <Link to="/docs">Documentation</Link>
        <Link to="/login">Sign in</Link>
      </div>
    </footer>
  );
}
function Sample() {
  const [tab, set] = useState("Deliveries");
  const r = records[0];
  return (
    <section id="product" className="wrap sample">
      <div className="between sample-title">
        <span className="eyebrow">
          <PanelsTopLeft />
          Console preview
        </span>
        <Link className="textlink" to="/preview">
          Explore sample workspace <ArrowUpRight />
        </Link>
      </div>
      <div className="monitor">
        <div className="between monitor-head">
          <div className="flex gap-6">
            {["Deliveries", "Events", "Endpoints"].map((name, i) => {
              const Icon = [Send, Braces, Webhook][i];
              return (
                <button key={name} aria-pressed={tab === name} onClick={() => set(name)}>
                  <Icon />
                  {name}
                </button>
              );
            })}
          </div>
          <span className="mono text-xs">Sample data</span>
        </div>
        <div className="sample-body">
          <div className="sample-list">
            {tab === "Endpoints"
              ? destinations.map((item) => (
                  <Link key={item.id} to={"/preview/endpoints?id=" + item.id}>
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="typebox">
                        <Webhook />
                      </span>
                      <span className="truncate">
                        {item.name}
                        <small>{item.url}</small>
                      </span>
                    </span>
                    <Status value={item.active ? "active" : "inactive"} />
                    <ArrowUpRight className="ml-auto" />
                  </Link>
                ))
              : records.slice(0, 5).map((item) => (
                  <Link
                    key={item.id}
                    to={
                      "/preview/" +
                      tab.toLowerCase() +
                      "?id=" +
                      (tab === "Events" ? item.id : item.deliveryId)
                    }
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="typebox">
                        <Braces />
                      </span>
                      <span className="truncate">
                        {item.type}
                        <small>{tab === "Events" ? item.id : item.deliveryId}</small>
                      </span>
                    </span>
                    <Status value={item.status} />
                    <span className="mono subtle">{item.ms ? item.ms + " ms" : "—"}</span>
                  </Link>
                ))}
          </div>
          <div className="sample-detail">
            <div className="between">
              <h3>
                {tab === "Endpoints"
                  ? "Destination"
                  : tab === "Events"
                    ? "Event payload"
                    : "Execution history"}
              </h3>
              <span className="mono subtle">{tab === "Endpoints" ? r.target.id : r.id}</span>
            </div>
            {tab === "Deliveries" ? (
              <div className="steps">
                {[
                  "Event persisted",
                  "Delivery queued",
                  "Worker dispatched",
                  "HTTP 204 received",
                ].map((s, i) => (
                  <div key={s}>
                    <Check />
                    {s}
                    <small>{["0 ms", "+2 ms", "+2 s", "+86 ms"][i]}</small>
                  </div>
                ))}
              </div>
            ) : (
              <pre>{JSON.stringify(tab === "Events" ? r.payload : r.target, null, 2)}</pre>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Code() {
  return (
    <div className="snippet">
      <div className="between">
        <span>POST &nbsp; /webhooks</span>
        <CopyButton text={example} />
      </div>
      <pre>{example}</pre>
    </div>
  );
}

export function Landing() {
  return (
    <div className="public">
      <Header />
      <main>
        <section className="wrap hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <i />
              Webhook infrastructure
            </div>
            <h1>
              Webhooks,
              <br />
              without the
              <br />
              uncertainty<span>.</span>
            </h1>
            <p>
              Send events once. Relay stores them, queues delivery, and records what happens at
              every endpoint.
            </p>
            <div className="flex gap-3 flex-wrap">
              <Link className="btn accent" to="/register">
                Get started <ArrowRight />
              </Link>
              <Link className="btn" to="/docs">
                <BookOpen />
                Documentation
              </Link>
            </div>
          </div>
          <Diagram />
        </section>
        <Sample />
        <section className="wrap split problems">
          <div>
            <div className="eyebrow">
              <Activity />
              Delivery reliability
            </div>
            <h2>
              Know what happened
              <br />
              after the POST.
            </h2>
          </div>
          <div className="prose">
            <p>
              A destination can go offline. A timeout can hide a successful delivery. Resending
              blindly can create duplicates, and an event held only in memory can disappear on
              restart.
            </p>
            <p>
              Relay commits the event to PostgreSQL before acknowledging it. Independent workers
              send the request and record the HTTP status, duration and failure details.
            </p>
            <p>
              <b>Planned</b> · Automatic retries with backoff, abandoned job recovery and manual
              replay. Today, a failed delivery stays failed.
            </p>
          </div>
        </section>
        <section id="how" className="wrap split">
          <div>
            <div className="eyebrow">
              <Route />
              How it works
            </div>
            <h2>From event to endpoint.</h2>
            <ol className="sequence">
              {[
                "Register a named destination URL.",
                "Submit a typed event and JSON payload.",
                "Relay persists the event and queues the job.",
                "A worker sends the payload to your endpoint.",
                "Inspect the outcome in the admin console.",
              ].map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <Code />
        </section>
      </main>
      <Footer />
    </div>
  );
}
export function Docs() {
  return (
    <div className="public">
      <Header />
      <main className="docs prose">
        <div className="eyebrow">
          <BookOpen />
          Quickstart
        </div>
        <h1>Send your first webhook</h1>
        <p>
          Start the API, scheduler and worker with PostgreSQL and Redis running. For local testing,
          start the sample receiver with <code>node receiver.ts</code>.
        </p>
        <h2>1. Sign in</h2>
        <p>
          <Link to="/register">Create an account</Link> or <Link to="/login">sign in</Link> and
          complete Turnstile verification. Both forms start a session. To follow along in the
          console, use the Send event button in Events.
        </p>
        <p>
          For API clients, <code>POST /auth/register</code> and <code>POST /auth/login</code>{" "}
          require a fresh <code>turnstileToken</code> for the corresponding action alongside your
          credentials. The curl example uses the returned <code>accessToken</code> as the shell
          variable <code>TOKEN</code>. Keep it private.
        </p>
        <h2>2. Register an endpoint</h2>
        <p>
          Open <Link to="/console/endpoints">Endpoints</Link> or POST this JSON to{" "}
          <code>/endpoints</code> with your bearer token. Copy the returned endpointId. This local
          URL requires the development receiver exception.
        </p>
        <pre>
          {JSON.stringify(
            { name: "Local receiver", url: "http://127.0.0.1:4000/receive" },
            null,
            2,
          )}
        </pre>
        <h2>3. Submit the event</h2>
        <p>
          Replace YOUR_ENDPOINT_UUID with the ID from step 2. The receiver gets only the payload and
          an X-Relay-Event-Id header.
        </p>
        <Code />
        <h2>4. Check the result</h2>
        <p>
          <code>202 Accepted</code> confirms storage. Save the event and delivery IDs. Check your
          receiver for the payload or ask an administrator to inspect the delivery and attempts. A
          failed attempt currently requires manual investigation.
        </p>
      </main>
      <Footer />
    </div>
  );
}
