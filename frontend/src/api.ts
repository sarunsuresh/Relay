import { QueryClient } from "@tanstack/react-query";

export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15_000, refetchOnWindowFocus: false } },
});
export type Session = { sub: string; role: "admin" | "user"; exp: number };
type Tokens = { accessToken: string; expiresIn: number };
let token: string | undefined;
let refreshing: Promise<Session | null> | undefined;
let generation = 0;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, body?: unknown, bearer?: string): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(bearer && { Authorization: "Bearer " + bearer }),
    },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const details = data?.issues?.[0];
    const retry = response.headers.get("Retry-After");
    let message = details
      ? [details.path.join("."), details.message].filter(Boolean).join(" · ")
      : data?.error || "Relay API unavailable. Check the server on port 3000.";
    if (retry) message += " Try again in " + retry + "s.";
    throw new ApiError(message, response.status, data?.requestId);
  }
  return data;
}

function remember(tokens: Tokens, version: number): Session | null {
  if (version !== generation) return null;
  // Claims drive navigation only. Express verifies the JWT on each protected request.
  const claims: Session = JSON.parse(
    atob(tokens.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
  );
  const previous = cache.getQueryData<Session>(["session"]);
  if (previous && (previous.sub !== claims.sub || previous.role !== claims.role)) {
    clearSession();
    return null;
  }
  token = tokens.accessToken;
  cache.setQueryData(["session"], claims);
  return claims;
}

export function clearSession() {
  generation++;
  token = undefined;
  cache.setQueryData(["session"], null);
  cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
  cache.getMutationCache().clear();
}

export function refresh() {
  if (!refreshing) {
    const version = generation;
    refreshing = request<Tokens>("/auth/refresh", {})
      .then((tokens) => remember(tokens, version))
      .catch((err) => {
        if (err.status !== 401) throw err;
        if (version === generation) clearSession();
        return null;
      })
      .finally(() => {
        refreshing = undefined;
      });
  }
  return refreshing;
}

export async function startRegistration(fields: unknown) {
  const result = await request<Tokens | { previewCode?: string }>("/auth/register", fields);
  if (!("accessToken" in result)) return result;
  clearSession();
  remember(result, generation);
}
export async function signIn(fields: {
  email: string;
  password: string;
  name?: string;
  turnstileToken?: string;
  code?: string;
}) {
  const tokens = await request<Tokens>(
    fields.name === undefined ? "/auth/login" : "/auth/verify",
    fields,
  );
  clearSession();
  return remember(tokens, generation);
}
export async function signOut() {
  await refreshing?.catch(() => null);
  await request("/auth/logout", {});
  clearSession();
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const used = token;
  if (!used) throw new Error("Sign in to continue.");
  try {
    return await request<T>(path, body, used);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;
    if (used === token) await refresh();
    if (!token) throw err;
    return request<T>(path, body, token);
  }
}

export function googleConfig() {
  return request<{ enabled: false } | { enabled: true; clientId: string; nonce: string }>("/auth/google");
}
export async function googleLogin(credential: string) {
  const tokens = await request<Tokens>("/auth/google", { credential });
  clearSession();
  remember(tokens, generation);
}
