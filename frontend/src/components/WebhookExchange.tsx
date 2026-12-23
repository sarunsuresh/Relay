import { ArrowRight, Globe, Server, Waypoints } from "lucide-react";
import { CopyButton } from "./ui";

export function RouteDiagram() {
  return (
    <div className="route-diagram" aria-label="Webhook route">
      <div>
        <Globe />
        <b>Sender</b>
        <small>Any JSON webhook</small>
      </div>
      <ArrowRight />
      <div>
        <Waypoints />
        <b>Relay</b>
        <small>Incoming URL</small>
      </div>
      <ArrowRight />
      <div>
        <Server />
        <b>Your service</b>
        <small>Destination URL</small>
      </div>
    </div>
  );
}

export function IncomingAddress({ url, preview }: { url: string; preview: boolean }) {
  return (
    <>
      <div className="source-url">
        <code>{url}</code>
        <CopyButton text={url} label="Copy incoming URL" />
      </div>
      <small>
        {preview ? (
          "Example URL only. Sign in and register your service for a working URL."
        ) : (
          <>
            {url.startsWith("http://") &&
              "This address works locally. External services need a public HTTPS address. "}
            Keep this URL private. Relay does not verify sender signatures.
          </>
        )}
      </small>
    </>
  );
}

export function WebhookExchange({ destination }: { destination: string }) {
  return (
    <section className="exchange">
      <h3>What the sender receives</h3>
      <pre>
        <span>HTTP 202 Accepted</span>
        {"\nContent-Type: application/json\n\n"}
        {'{"accepted":true}'}
      </pre>
      <p>
        Relay returns this response after saving the event. Delivery to your service happens
        separately.
      </p>
      <details>
        <summary>Example request to your service</summary>
        <pre>
          POST {destination}
          {"\nContent-Type: application/json\nX-Relay-Event-Id: <event UUID>\n\n"}
          {'{"type":"order.created","orderId":721}'}
        </pre>
        <p>
          Relay forwards the JSON payload. Return a 2xx status to mark delivery successful. Check
          Deliveries for the actual status.
        </p>
      </details>
    </section>
  );
}
