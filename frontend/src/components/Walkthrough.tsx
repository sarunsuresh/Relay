import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ArrowLeft, ArrowRight, Check, Compass } from "lucide-react";
import { useSearchParams } from "react-router-dom";

type Step = [heading: string, instruction: string, example: string];
const tours: Record<string, Step[]> = {
  "": [
    [
      "Start with a destination",
      "Register the URL of the service that should receive webhook requests in Endpoints.",
      "Your service\napi.example.com/hooks",
    ],
    [
      "Connect the sender",
      "Paste the incoming URL into the webhook settings of any service that sends JSON.",
      "Sender  →  Relay  →  Your app",
    ],
    [
      "Follow an event",
      "Open a recent event to see its JSON and delivery attempts. Insights shows performance over time.",
      "order.created  →  HTTP 204",
    ],
  ],
  endpoints: [
    [
      "Register your service",
      "Choose New endpoint and enter the URL where your application accepts JSON POST requests.",
      "Your service URL\nhttps://api.example.com/orders",
    ],
    [
      "Copy the incoming URL",
      "Relay creates a private URL for this destination. Paste it into the webhook settings of the service that sends events.",
      "Sender  →  Relay\nhttps://relay.example/in/…",
    ],
    [
      "See what happens next",
      "Open Setup & response. The sender receives an acknowledgment, then Relay forwards the payload to your service.",
      'HTTP 202 Accepted\n{"accepted":true}',
    ],
  ],
  events: [
    [
      "Identify the source",
      "Choose Incoming URL in the source filter to separate webhooks from Playground and API submissions.",
      "Incoming URL  →  order.created",
    ],
    [
      "Find a specific event",
      "Search by event type or ID. Narrow the list by endpoint, date or status.",
      "order.created  ·  Billing API",
    ],
    [
      "Inspect the payload",
      "Select an event to inspect the JSON and follow the link to its delivery timeline.",
      "Event  →  Delivery  →  Attempts",
    ],
  ],
  deliveries: [
    [
      "Read the outcome",
      "Each row follows one event to a destination. A successful request returns an HTTP 2xx status.",
      "HTTP 204  ·  Succeeded",
    ],
    [
      "Investigate failures",
      "Filter by Failed, then select a delivery to inspect each attempt, response code and duration.",
      "Attempt 1  ·  HTTP 503  ·  118 ms",
    ],
    [
      "Test a change",
      "Open the payload in Playground. Review the destination before confirming a live send, which creates a new event.",
      "Review  →  Confirm  →  New delivery",
    ],
  ],
  insights: [
    [
      "Pick a scope",
      "Filter by endpoint and compare the last 7, 14 or 30 days. Dates use UTC.",
      "All endpoints  ·  Last 7 days",
    ],
    [
      "Find failure patterns",
      "Select a heatmap cell to inspect failed attempts by weekday and hour. A successful retry can follow a failed attempt.",
      "Mon 09:00 UTC  ·  2 failures",
    ],
    [
      "Check availability",
      "Observed uptime uses minutes with traffic. Gray periods have no observations. Compare response times with retry waits below.",
      "HTTP 503  →  10s wait  →  HTTP 200",
    ],
  ],
  playground: [
    [
      "Try a safe test",
      "Keep Relay echo selected. Pick a sample payload or edit the JSON. Echo sends nothing to your service.",
      "Sandbox  ·  order.created",
    ],
    [
      "Test failure handling",
      "Choose 422 or 503 as the receiver response and select Send test. Inspect the response body and time.",
      "HTTP 422  ·  Validation error",
    ],
    [
      "Use a real destination",
      "In a signed-in workspace, select a saved service and review the payload. Only confirm if you intend to trigger real actions.",
      "Review live event  →  Confirm",
    ],
  ],
  keys: [
    [
      "Create a submission key",
      "Name a key for each integration. A key can submit events to your endpoints only.",
      "Key name  ·  Staging server",
    ],
    [
      "Keep the secret safe",
      "Copy the full key when it appears. Store it on your server and use it in the authorization header.",
      "Authorization: Bearer $RELAY_KEY",
    ],
    [
      "Replace a key",
      "Create a replacement, update your integration and then revoke the old key. Revocation takes effect immediately.",
      "Create  →  Update  →  Revoke",
    ],
  ],
  billing: [
    [
      "Check monthly usage",
      "The usage meter counts deliveries in the current UTC month. The allowance is illustrative.",
      "Free  ·  $0 per month",
    ],
    [
      "Compare the plans",
      "Review included features. Premium tiers are previews and cannot be purchased.",
      "Free  ·  Pro  ·  Scale",
    ],
    [
      "Save a statement",
      "Download a summary of this month’s usage. No payment is collected.",
      "Usage statement  ·  $0 due",
    ],
  ],
  settings: [
    [
      "Personalize your profile",
      "Choose an avatar color and edit your display name. The initials update as you type.",
      "Alex Rivera  →  AR",
    ],
    [
      "Name your workspace",
      "Enter a workspace name and choose Save changes. In preview, changes last for the demo session.",
      "Workspace  ·  Acme Studio",
    ],
    [
      "Control refresh frequency",
      "Choose how often activity refreshes in this browser, or select manual refresh.",
      "Every 4s  ·  15s  ·  60s  ·  Manual",
    ],
  ],
  "admin/users": [
    [
      "Find an account",
      "Browse the user list and select a name to inspect that account.",
      "Users  →  Account",
    ],
    [
      "Inspect activity",
      "Switch between the account’s events and endpoints.",
      "Events  /  Endpoints",
    ],
  ],
  admin: [
    [
      "Review activity",
      "Compare pending, successful and failed deliveries across accounts.",
      "All accounts  ·  Delivery totals",
    ],
    [
      "Look for changes",
      "Review daily counts in the 30-day report and open All deliveries to investigate.",
      "Daily volume  →  All deliveries",
    ],
  ],
  "admin/deliveries": [
    [
      "Narrow the list",
      "Filter by status and date to find delivery issues across accounts.",
      "Failed  ·  UTC date",
    ],
    [
      "Inspect attempts",
      "Select a delivery to review HTTP status, duration and errors.",
      "Delivery  →  Attempt history",
    ],
  ],
  "admin/queue": [
    [
      "Queue monitoring is planned",
      "Use the system overview to check pending jobs until queue monitoring is available.",
      "Pending  →  Processing",
    ],
    [
      "Inspect individual jobs",
      "Open All deliveries to find records by status.",
      "All deliveries  →  Pending",
    ],
  ],
  "admin/health": [
    [
      "Health monitoring is planned",
      "The health API is not connected yet. Use the system overview for current delivery outcomes.",
      "System overview  →  Failed",
    ],
    [
      "Review destination health",
      "Insights shows observed availability for your own workspace, based on real traffic.",
      "Insights  →  Observed uptime",
    ],
  ],
};

const seen = new Set<string>();
function firstVisit(key: string) {
  if (seen.has(key)) return false;
  try {
    return !localStorage.getItem(key);
  } catch {
    return true;
  }
}
export type TourControl = { start: () => void };
export function Walkthrough({
  path,
  title,
  uid,
  control,
}: {
  path: string;
  title: string;
  uid: string;
  control: Ref<TourControl>;
}) {
  const key = "relay.tour.v1:" + uid + ":" + (path || "overview");
  const steps = tours[path];
  const [step, setStep] = useState<number | null>(() => (firstVisit(key) ? 0 : null));
  const container = useRef<HTMLElement>(null);
  const [params] = useSearchParams();
  const visible = !!steps && step !== null && !params.has("id") && !params.has("new");
  useEffect(() => {
    if (!visible) return;
    seen.add(key);
    try {
      localStorage.setItem(key, "seen");
    } catch {
      /* Private browsing may restrict storage. */
    }
  }, [visible, key]);
  useImperativeHandle(control, () => ({
    start() {
      setStep(0);
      requestAnimationFrame(() => {
        container.current?.focus({ preventScroll: true });
        container.current?.scrollIntoView({ block: "nearest" });
      });
    },
  }));
  if (!visible || step === null) return null;
  const [heading, description, example] = steps[step];
  const last = step === steps.length - 1;
  return (
    <section
      className="walkthrough"
      tabIndex={-1}
      aria-label={title + " walkthrough"}
      ref={container}
      onKeyDown={(e) => {
        if (e.key === "Escape") setStep(null);
      }}
    >
      <div className="between">
        <span className="guide-label">
          <Compass />
          {title} tour · {step + 1} of {steps.length}
        </span>
        <button className="textlink" onClick={() => setStep(null)}>
          Skip tour
        </button>
      </div>
      <div className="guide-body" aria-live="polite" aria-atomic="true">
        <div>
          <h3>{heading}</h3>
          <p>{description}</p>
        </div>
        <div className="guide-example">
          <small>Example</small>
          <code>{example}</code>
        </div>
      </div>
      <div className="between">
        <div className="guide-progress" aria-hidden="true">
          {steps.map(([name], i) => (
            <i key={name} className={i <= step ? "reached" : ""} />
          ))}
        </div>
        <div className="actions">
          {step > 0 && (
            <button className="textlink" onClick={() => setStep(step - 1)}>
              <ArrowLeft />
              Back
            </button>
          )}
          <button className="btn dark" onClick={() => setStep(last ? null : step + 1)}>
            {last ? (
              <>
                Finish tour
                <Check />
              </>
            ) : (
              <>
                Next
                <ArrowRight />
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
