import { useEffect, useRef, useState } from "react";
import { googleConfig, googleLogin } from "../api";

type Identity = {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (result: { credential: string }) => void;
  }): void;
  renderButton(element: HTMLElement, options: Record<string, string | number>): void;
};

let loading: Promise<Identity> | undefined;
function loadGoogle() {
  return loading ??= new Promise<Identity>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      const identity = (window as Window & { google?: { accounts: { id: Identity } } }).google?.accounts.id;
      if (identity) resolve(identity);
      else reject();
    };
    script.onerror = () => reject();
    document.head.append(script);
  });
}

export function GoogleLogin() {
  const button = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    async function render() {
      const config = await googleConfig();
      if (!active || !config.enabled) return;
      const google = await loadGoogle();
      if (!active || !button.current) return;
      google.initialize({
        client_id: config.clientId,
        nonce: config.nonce,
        callback: ({ credential }) => {
          if (!active) return;
          setError("");
          googleLogin(credential).catch((err) => setError(err.message));
        },
      });
      google.renderButton(button.current, {
        type: "standard", size: "large", text: "continue_with",
        width: Math.min(400, button.current.clientWidth),
      });
      setReady(true);
    }
    void render().catch(() => active && setError("Could not load Google sign-in. Refresh to retry."));
    return () => { active = false; };
  }, []);
  return (
    <div style={{ textAlign: "center", marginBlock: ready || error ? 16 : 0 }}>
      <div ref={button} style={{ display: "flex", justifyContent: "center" }} />
      {error && <p role="alert">{error}</p>}
      {ready && <small className="subtle">or continue with email</small>}
    </div>
  );
}
