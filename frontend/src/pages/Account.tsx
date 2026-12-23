import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Check, KeyRound, Plus, Trash2, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { api, cache } from "../api";
import { CopyButton, Empty, ErrorBox, Loading, Meta, Panel, date, short } from "../components/ui";

const colors = { ember: "#b64618", iris: "#6549bc", ocean: "#216991", moss: "#327252" };
type Profile = {
  name: string;
  workspace: string;
  color: keyof typeof colors;
  id: string;
  email: string;
  role: string;
  created: string;
};
const sample: Profile = {
  name: "Alex Rivera",
  workspace: "Acme Studio",
  color: "ember",
  id: "usr_sample",
  email: "alex@example.com",
  role: "Demo user",
  created: "2026-01-02T00:00:00Z",
};
export type Context = { preview: boolean; uid: string };
export function useProfile({ preview, uid }: Context) {
  return useQuery({
    queryKey: ["profile", uid],
    queryFn: () => api<Profile>("/account/profile"),
    enabled: !!uid && !preview,
    initialData: preview ? sample : undefined,
    staleTime: Infinity,
  });
}
export function Avatar({ profile }: { profile: Profile }) {
  return (
    <span className="portrait" style={{ background: colors[profile.color] }}>
      {profile.name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function useRefresh(uid: string) {
  return useQuery({
    queryKey: ["refreshInterval", uid],
    initialData: () => localStorage.getItem("refresh:" + uid) ?? "4000",
    enabled: false,
  }).data;
}
export function Settings(props: Context) {
  const profile = useProfile(props);
  return (
    <>
      <header className="page-head">
        <h1>Settings</h1>
        <p>Manage your profile and console preferences.</p>
      </header>
      {profile.isLoading ? (
        <Loading />
      ) : profile.data ? (
        <ProfileForm {...props} profile={profile.data} />
      ) : (
        <ErrorBox error={profile.error} retry={() => profile.refetch()} />
      )}
    </>
  );
}

function ProfileForm({ profile, preview, uid }: Context & { profile: Profile }) {
  const [name, setName] = useState(profile.name);
  const [workspace, setWorkspace] = useState(profile.workspace);
  const [color, setColor] = useState(profile.color);
  const interval = useRefresh(uid);
  const save = useMutation({
    mutationFn: async () => {
      const fields = { name: name.trim(), workspace: workspace.trim(), color };
      return preview ? { ...profile, ...fields } : api<Profile>("/account/profile", fields);
    },
    onSuccess: (next) => {
      cache.setQueryData(["profile", uid], next);
      setName(next.name);
      setWorkspace(next.workspace);
    },
  });
  const dirty = name !== profile.name || workspace !== profile.workspace || color !== profile.color;
  return (
    <div className="pair">
      <form
        className="surface pile"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h3>Profile</h3>
        <div className="identity-row">
          <Avatar profile={{ ...profile, color, name: name.trim() || profile.name }} />
          <div>
            <b>{name || profile.name}</b>
            <p>{profile.email}</p>
          </div>
        </div>
        <fieldset>
          <legend>Avatar color</legend>
          <div className="swatches">
            {(Object.keys(colors) as Profile["color"][]).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={c === color}
                onClick={() => setColor(c)}
                style={{ background: colors[c] }}
              >
                {c === color && <Check />}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Display name
          <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Workspace name
          <input
            required
            maxLength={60}
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value)}
          />
        </label>
        <ErrorBox error={save.error} />
        <div className="actions">
          <button
            className="btn dark"
            disabled={!dirty || !workspace.trim() || !name.trim() || save.isPending}
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </button>
          {dirty ? (
            <button
              className="textlink"
              type="button"
              onClick={() => {
                setName(profile.name);
                setWorkspace(profile.workspace);
                setColor(profile.color);
                save.reset();
              }}
            >
              Discard
            </button>
          ) : (
            save.isSuccess && (
              <small role="status">{preview ? "Saved in this preview" : "Changes saved"}</small>
            )
          )}
        </div>
      </form>
      <div className="pile">
        <section className="surface">
          <h3>
            <ShieldCheck /> Account details
          </h3>
          <Meta
            data={{
              "Account ID": (
                <>
                  {short(profile.id)} <CopyButton text={profile.id} />
                </>
              ),
              Role: profile.role,
              Joined: date(profile.created),
            }}
          />
          <Link className="textlink" to={(preview ? "/preview" : "/console") + "/keys"}>
            Manage API keys →
          </Link>
        </section>
        <section className="surface pile">
          <h3>
            <SlidersHorizontal /> Preferences
          </h3>
          <label>
            Activity refresh
            <select
              value={interval}
              onChange={(e) => {
                const value = e.target.value;
                localStorage.setItem("refresh:" + uid, value);
                cache.setQueryData(["refreshInterval", uid], value);
              }}
            >
              <option value="4000">Every 4 seconds</option>
              <option value="15000">Every 15 seconds</option>
              <option value="60000">Every minute</option>
              <option value="0">Manual only</option>
            </select>
          </label>
          <p>Applies to live activity on this browser. Sample data stays fixed.</p>
        </section>
      </div>
    </div>
  );
}

type Key = { id: string; name: string; created: string; lastUsed?: string; suffix: string };
export function Keys({ preview, uid }: Context) {
  const key = ["keys", uid];
  const keys = useQuery({
    queryKey: key,
    queryFn: () => api<Key[]>("/account/keys"),
    enabled: !preview,
    initialData: preview ? [] : undefined,
  });
  const [panel, setPanel] = useState<Key | "new" | null>(null);
  const [secret, setSecret] = useState("");
  const create = useMutation({
    gcTime: 0,
    mutationFn: async (name: string) => {
      const dummy = "demo_" + crypto.randomUUID();
      const { secret, ...item } = preview
        ? {
            id: dummy,
            name,
            secret: dummy,
            created: new Date().toISOString(),
            suffix: dummy.slice(-6),
          }
        : await api<Key & { secret: string }>("/account/keys", { name });
      setSecret(secret);
      cache.setQueryData<Key[]>(key, (old) => [item, ...(old ?? [])]);
    },
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      if (!preview) await api("/account/keys/revoke", { id });
      cache.setQueryData<Key[]>(key, (old) => old?.filter((k) => k.id !== id));
      setPanel(null);
    },
  });
  function close() {
    if (create.isPending || revoke.isPending) return;
    setPanel(null);
    setSecret("");
    create.reset();
    revoke.reset();
  }
  return (
    <>
      <header className="between page-head">
        <h1>API keys</h1>
        <button className="btn dark" onClick={() => setPanel("new")} disabled={!keys.data}>
          <Plus />
          New key
        </button>
      </header>
      <div className="pile">
        <section className="surface pile">
          <h3>
            <KeyRound /> Submission keys
          </h3>
          <p>
            {preview
              ? "Preview keys only work as examples."
              : "Use a key as a bearer token to send events to your own endpoints. Keys cannot read activity or manage settings."}
          </p>
          <ErrorBox error={keys.error} retry={() => keys.refetch()} />
          {keys.isLoading ? (
            <Loading />
          ) : keys.data?.length ? (
            keys.data.map((k) => (
              <div className="key-line between" key={k.id}>
                <div>
                  <b>{k.name}</b>
                  <p className="mono">•••• {k.suffix}</p>
                  <small>
                    Created {date(k.created)} ·{" "}
                    {k.lastUsed ? "Last used " + date(k.lastUsed) : "Unused"}
                  </small>
                </div>
                <button className="btn" onClick={() => setPanel(k)}>
                  <Trash2 />
                  Revoke
                </button>
              </div>
            ))
          ) : (
            <Empty title="No API keys">
              <p>Create a separate key for each integration.</p>
            </Empty>
          )}
        </section>
        <section className="surface pile">
          <h3>Send from your server</h3>
          <p>Set RELAY_KEY and ENDPOINT_ID in your environment first.</p>
          <pre className="code-block">{`curl ${location.origin}/webhooks \\
  -H "Authorization: Bearer $RELAY_KEY" \\
  -H 'Content-Type: application/json' \\
  -d "{\\"endpointId\\":\\"$ENDPOINT_ID\\",\\"eventType\\":\\"order.created\\",\\"payload\\":{\\"id\\":721}}"`}</pre>
        </section>
      </div>
      {panel && (
        <Panel close={close} title={panel === "new" ? "New API key" : "Revoke key"}>
          {panel === "new" ? (
            secret ? (
              <div className="pile">
                <p>
                  {preview
                    ? "This demo key cannot authorize requests."
                    : "Copy this now. Relay will only show the last six characters later."}
                </p>
                <div className="between">
                  <code>{secret}</code>
                  <CopyButton text={secret} />
                </div>
                <button className="btn dark" onClick={close}>
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  create.mutate(String(new FormData(e.currentTarget).get("name")).trim());
                }}
              >
                <label>
                  Key name
                  <input
                    name="name"
                    required
                    pattern=".*\S.*"
                    maxLength={60}
                    placeholder="Staging server"
                  />
                </label>
                <ErrorBox error={create.error} />
                <button className="btn dark" disabled={create.isPending}>
                  Create key
                </button>
              </form>
            )
          ) : (
            <div className="pile">
              <p>Requests using “{panel.name}” will stop working immediately.</p>
              <ErrorBox error={revoke.error} />
              <div className="actions">
                <button className="btn" onClick={close}>
                  Cancel
                </button>
                <button
                  className="btn accent"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(panel.id)}
                >
                  Revoke key
                </button>
              </div>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}
