import { useEffect, useRef, useState } from "react";

type Widget = {
  render: (
    target: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: "compact" | "flexible";
      theme: "light";
      retry: "never";
      "response-field": false;
      callback: (token: string) => void;
      "error-callback": () => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
    },
  ) => string;
  remove: (id: string) => void;
};

const sitekey =
  import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ||
  (import.meta.env.DEV ? "1x00000000000000000000AA" : "");
let loading: Promise<Widget> | undefined;

// Load the script only on auth pages. Each form gets a fresh widget.
function loadWidget() {
  if (!loading) {
    loading = new Promise<Widget>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      const timeout = window.setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timeout);
        script.remove();
        loading = undefined;
        reject(new Error("Could not load Turnstile"));
      }
      script.onerror = fail;
      script.onload = () => {
        clearTimeout(timeout);
        const { turnstile } = window as Window & { turnstile?: Widget };
        if (turnstile) resolve(turnstile);
        else fail();
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

type Props = { action: "login" | "register"; onToken: (token: string) => void };

export function Turnstile({ action, onToken }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const configured = sitekey && !(import.meta.env.PROD && /^[123]x0+/.test(sitekey));

  useEffect(() => {
    if (!configured) return;
    let active = true;
    let remove: (() => void) | undefined;
    const fail = () => {
      if (!active) return;
      onToken("");
      setStatus("failed");
    };
    loadWidget()
      .then((widget) => {
        if (!active || !container.current) return;
        setStatus("ready");
        const id = widget.render(container.current, {
          sitekey,
          action,
          theme: "light",
          retry: "never",
          size: container.current.clientWidth < 300 ? "compact" : "flexible",
          "response-field": false,
          callback: (token) => {
            if (active) onToken(token);
          },
          "expired-callback": () => {
            if (active) onToken("");
          },
          "timeout-callback": fail,
          "error-callback": fail,
        });
        remove = () => widget.remove(id);
      })
      .catch(fail);
    return () => {
      active = false;
      remove?.();
    };
  }, [action, attempt, configured, onToken]);

  if (!configured)
    return (
      <p className="error" role="alert">
        Turnstile site key is missing or invalid.
      </p>
    );
  return (
    <div className="verification">
      <div ref={container} />
      {status === "loading" && <small role="status">Loading verification…</small>}
      {status === "failed" && (
        <div role="alert" className="error">
          Verification unavailable.
          <button
            type="button"
            className="underline"
            onClick={() => {
              setStatus("loading");
              setAttempt((n) => n + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
