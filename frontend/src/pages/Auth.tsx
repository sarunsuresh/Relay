import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Braces, Check, Layers, Pause, Play } from "lucide-react";
import { signIn, refresh } from "../api";
import { Logo, Loading, ErrorBox } from "../components/ui";
import { Turnstile } from "../components/Turnstile";
import { Diagram } from "../components/Diagram";

export function useSession(enabled = true) {
  return useQuery({ queryKey: ["session"], queryFn: refresh, enabled, staleTime: Infinity });
}

function DeliveryAnimation() {
  const figure = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  return (
    <figure className={paused ? "auth-flow paused" : "auth-flow"} ref={figure}>
      <Diagram />
      <figcaption>
        <div className="delivery-trace mono">
          <span>
            <Braces /> order.created
          </span>
          <i />
          <span>
            <Layers /> Queued
          </span>
          <i />
          <span>
            <Check /> 204 OK
          </span>
        </div>
        <button
          className="iconbtn motion-control"
          aria-label={paused ? "Play delivery animation" : "Pause delivery animation"}
          onClick={() => {
            const svg = figure.current?.querySelector<SVGSVGElement>(".diagram");
            if (paused) svg?.unpauseAnimations();
            else svg?.pauseAnimations();
            setPaused(!paused);
          }}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </figcaption>
    </figure>
  );
}

export function Auth({ register = false }: { register?: boolean }) {
  const session = useSession();
  const { state } = useLocation();
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const auth = useMutation({
    mutationFn: signIn,
    gcTime: 0,
    onError: () => {
      // Even an incorrect password can consume the verification token.
      setToken("");
      setChallenge((n) => n + 1);
    },
  });
  if (session.data)
    return <Navigate to={state?.from?.startsWith("/console/") ? state.from : "/console"} replace />;
  return (
    <main className="auth-page">
      <header className="between">
        <Logo />
        <Link className="textlink" to="/docs">
          Documentation <ArrowUpRight />
        </Link>
      </header>
      <section>
        <h1>{register ? "Create your account" : "Sign in to Relay"}</h1>
        <p className="subtle">
          {register
            ? "Register destinations and send your first event."
            : "Continue to your webhook console."}
        </p>
        {session.isLoading ? (
          <Loading />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!token || auth.isPending) return;
              const fields = new FormData(e.currentTarget);
              auth.mutate({
                turnstileToken: token,
                email: String(fields.get("email")),
                password: String(fields.get("password")),
                name: register ? String(fields.get("name")) : undefined,
              });
            }}
          >
            {register && (
              <label>
                Name
                <input name="name" autoComplete="name" maxLength={100} required />
              </label>
            )}
            <label>
              Email
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={register ? 12 : 1}
                maxLength={1024}
                required
              />
              {register && <small>Use at least 12 characters.</small>}
            </label>
            <Turnstile
              key={challenge}
              action={register ? "register" : "login"}
              onToken={setToken}
            />
            <ErrorBox error={auth.error ?? session.error} />
            <button className="btn dark" disabled={!token || auth.isPending}>
              {auth.isPending ? "Connecting…" : register ? "Create account" : "Sign in"}{" "}
              <ArrowRight />
            </button>
          </form>
        )}
        <p className="text-center subtle">
          {register ? "Already registered? " : "New to Relay? "}
          <Link className="textlink" state={state} to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </section>
      <DeliveryAnimation />
      <Link to="/preview" className="textlink preview-link">
        Explore sample workspace <ArrowRight />
      </Link>
    </main>
  );
}
