import {
  useState,
  useRef,
  useEffect,
  Children,
  isValidElement,
  cloneElement,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  CircleCheck,
  CircleX,
  Clock3,
  Copy,
  Inbox,
  LoaderCircle,
  X,
} from "lucide-react";
import { ApiError } from "../api";

export function Mark() {
  return (
    <svg viewBox="0 0 38 32" width="34" height="30" fill="currentColor" aria-hidden="true">
      <path d="M0 2h10l11 14L10 30H0l11-14zm16 0h10l11 14-11 14H16l11-14z" />
    </svg>
  );
}
export function Logo() {
  return (
    <Link to="/" aria-label="Relay home" className="logo">
      <Mark />
      Relay
    </Link>
  );
}
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, set] = useState("");
  return (
    <button
      type="button"
      className="iconbtn"
      title={state || label}
      aria-label={state || label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set("Copied");
        } catch {
          set("Select text to copy");
        }
        setTimeout(() => set(""), 1600);
      }}
    >
      {state === "Copied" ? <Check /> : <Copy />}
      {state && (
        <span role="status" className="copy-note">
          {state}
        </span>
      )}
    </button>
  );
}
export function ErrorBox({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return (
    <div className="error" role="alert">
      <AlertTriangle />
      <div>
        {error instanceof Error ? error.message : "Something went wrong."}
        {error instanceof ApiError && error.requestId && (
          <small className="block">Request {error.requestId}</small>
        )}
        {retry && (
          <button className="underline block mt-2" onClick={retry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
export function Loading() {
  return (
    <div className="center" role="status">
      <LoaderCircle className="animate-spin" /> Loading…
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Inbox />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Status({ value }: { value: string }) {
  const Icon =
    value === "succeeded" || value === "active"
      ? CircleCheck
      : value === "failed"
        ? CircleX
        : Clock3;
  return (
    <span className={"status " + value}>
      <Icon />
      {value}
    </span>
  );
}
export function Panel({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <article>
        <header className="between">
          <h2>{title}</h2>
          <button className="iconbtn" onClick={close} aria-label="Close">
            <X />
          </button>
        </header>
        {children}
      </article>
    </dialog>
  );
}
export function Payload({ data }: { data: unknown }) {
  const raw = JSON.stringify(data, null, 2);
  return (
    <div className="snippet">
      <div className="between">
        JSON payload <CopyButton text={raw} />
      </div>
      <pre>{raw}</pre>
    </div>
  );
}
export function Meta({ data }: { data: Record<string, ReactNode> }) {
  return (
    <dl>
      {Object.entries(data).map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Table({ headings, children }: { headings: string[]; children: ReactNode }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headings.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Children.map(children, (row) => {
            if (!isValidElement<{ children: ReactNode }>(row)) return row;
            return cloneElement(
              row,
              {},
              Children.map(row.props.children, (cell, index) =>
                isValidElement<{ "data-heading"?: string }>(cell)
                  ? cloneElement(cell, { "data-heading": headings[index] })
                  : cell,
              ),
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function Metrics({ items }: { items: Record<string, ReactNode> }) {
  return (
    <div className="metrics">
      {Object.entries(items).map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
export const date = (time?: string | null) =>
  time
    ? new Date(time).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
    : "—";
export const short = (id: string) => (id.length > 18 ? id.slice(0, 8) + "…" + id.slice(-4) : id);
