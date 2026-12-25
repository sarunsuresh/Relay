import { GoogleLogin } from "../components/GoogleLogin";
import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation } from "react-router-dom";
import {
  Eye,
  EyeOff,
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  Layers,
  Pause,
  Play,
} from "lucide-react";
import { signIn, startRegistration, refresh } from "../api";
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
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState<{ email: string; previewCode?: string }>();
  const auth = useMutation({
    mutationFn: async (fields: Parameters<typeof signIn>[0]) => {
      if (register && !step) {
        const result = await startRegistration(fields);
        if (!result) return;
        setStep({ email: fields.email, ...result });
        setVisible(false);
        setToken("");
      } else await signIn(fields);
    },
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
        <div className="step-label">
          {register ? (step ? "02 / Verify email" : "01 / Your details") : "Workspace access"}
        </div>
        <h1>
          {step ? "Verify your email" : register ? "Create your account" : "Sign in to Relay"}
        </h1>
        <p className="subtle">
          {step
            ? step.previewCode
              ? "Local test for " + step.email
              : "Enter the code sent to " + step.email
            : register
              ? "Get a private incoming URL for each destination."
              : "Continue to your webhook console."}
        </p>
        {!step && !session.isLoading && <GoogleLogin />}
        {session.isLoading ? (
          <Loading />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if ((!token && !step) || auth.isPending) return;
              const fields = new FormData(e.currentTarget);
              auth.mutate({
                turnstileToken: step ? undefined : token,
                code: step ? String(fields.get("code")) : undefined,
                email: String(fields.get("email")),
                password: String(fields.get("password")),
                name: register ? String(fields.get("name")) : undefined,
              });
            }}
          >
            <div className="identity" hidden={!!step}>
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
                <span className="secret-input">
                  <input
                    name="password"
                    type={visible ? "text" : "password"}
                    autoComplete={register ? "new-password" : "current-password"}
                    minLength={register ? 12 : 1}
                    maxLength={1024}
                    required
                  />
                  <button
                    type="button"
                    className="iconbtn"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff /> : <Eye />}
                  </button>
                </span>
                {register && <small>Use at least 12 characters.</small>}
              </label>
            </div>
            {step ? (
              <>
                {step.previewCode && (
                  <div className="local-code">
                    Local preview · No email sent<strong>{step.previewCode}</strong>
                  </div>
                )}
                <label>
                  Verification code
                  <input
                    className="otp"
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="000000"
                    required
                    autoFocus
                  />
                  <small>Expires in 10 minutes</small>
                </label>
                <button
                  type="button"
                  className="textlink"
                  onClick={() => {
                    setStep(undefined);
                    auth.reset();
                    setChallenge((n) => n + 1);
                  }}
                >
                  Edit details or request a new code
                </button>
              </>
            ) : (
              <Turnstile
                key={challenge}
                action={register ? "register" : "login"}
                onToken={setToken}
              />
            )}
            <ErrorBox error={auth.error ?? session.error} />
            <button className="btn dark" disabled={(!step && !token) || auth.isPending}>
              {auth.isPending
                ? "Connecting…"
                : step
                  ? "Verify and create account"
                  : register
                    ? "Continue"
                    : "Sign in"}{" "}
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
