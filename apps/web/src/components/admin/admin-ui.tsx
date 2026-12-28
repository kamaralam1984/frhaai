"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Plug, RefreshCw, Trash2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

function useApi<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return setError(`Request failed (${r.status})`);
    setData((await r.json()) as T);
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);
  return { data, error, reload: load };
}

const Card = ({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) => (
  <section aria-label={title} className="rounded-[var(--radius-card)] border border-line bg-surface">
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
      <h2 className="text-[0.9375rem] font-semibold text-fg">{title}</h2>
      {action}
    </div>
    <div className="p-5">{children}</div>
  </section>
);

// ---------- Overview ----------
export function AdminOverview() {
  const health = useApi<{ ok: boolean; database: string; accounts: boolean; time: string }>("/api/health");
  const usage = useApi<{ users: number; verified: number; orgs: number; failures: number }>("/api/admin/usage");
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card title="System health" action={<Button size="sm" variant="ghost" onClick={() => { void health.reload(); void usage.reload(); }} aria-label="Refresh"><RefreshCw /></Button>}>
        {health.data ? (
          <ul className="grid gap-2 text-sm">
            <li className="flex justify-between"><span className="text-muted">Database</span><Badge tone={health.data.database === "up" ? "success" : "error"}>{health.data.database}</Badge></li>
            <li className="flex justify-between"><span className="text-muted">Accounts</span><Badge tone={health.data.accounts ? "success" : "warning"}>{health.data.accounts ? "configured" : "not configured"}</Badge></li>
            <li className="flex justify-between"><span className="text-muted">Checked</span><span className="tabular-nums text-fg">{new Date(health.data.time).toLocaleTimeString()}</span></li>
          </ul>
        ) : <p className="text-sm text-muted">{health.error ?? "Loading…"}</p>}
      </Card>
      <Card title="Users">
        {usage.data ? (
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted">Accounts</dt><dd className="text-2xl font-semibold tabular-nums text-fg">{usage.data.users}</dd></div>
            <div><dt className="text-muted">Verified</dt><dd className="text-2xl font-semibold tabular-nums text-fg">{usage.data.verified}</dd></div>
            <div><dt className="text-muted">Organisation plans</dt><dd className="text-2xl font-semibold tabular-nums text-fg">{usage.data.orgs}</dd></div>
            <div><dt className="text-muted">Provider errors (30 d)</dt><dd className="text-2xl font-semibold tabular-nums text-fg">{usage.data.failures}</dd></div>
          </dl>
        ) : <p className="text-sm text-muted">{usage.error ?? "Loading…"}</p>}
        <p className="mt-4 text-xs text-muted">Guest-mode users aren&apos;t counted: they have no account and nothing is sent to the server.</p>
      </Card>
    </div>
  );
}

// ---------- Users ----------
interface UserRow { id: string; name: string; email: string; emailVerified: boolean; role: string; banned: boolean | null; createdAt: string; subscription: { plan: string } | null }
export function AdminUsers({ subscriptions = false }: { subscriptions?: boolean }) {
  const [q, setQ] = useState("");
  const { data, error, reload } = useApi<{ users: UserRow[]; total: number }>(`/api/admin/users?q=${encodeURIComponent(q)}`);
  const patch = async (body: Record<string, unknown>) => {
    const r = await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) alertText((await r.json().catch(() => ({ error: "Failed" }))).error);
    void reload();
  };
  const [note, setNote] = useState<string | null>(null);
  const alertText = (m: string) => setNote(m);
  return (
    <Card title={subscriptions ? "Subscriptions" : `Users (${data?.total ?? "…"})`}>
      <label className="sr-only" htmlFor="uq">Search users</label>
      <Input id="uq" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      {note && <p role="alert" className="mt-3 text-sm text-error-text">{note}</p>}
      {error && <p className="mt-3 text-sm text-error-text">{error}</p>}
      <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Users table">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-muted"><tr><th className="py-2 font-medium">User</th><th className="font-medium">Verified</th>{subscriptions ? <th className="font-medium">Plan</th> : <th className="font-medium">Role</th>}<th className="font-medium">Status</th><th className="font-medium"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody className="divide-y divide-line">
            {data?.users.map((u) => (
              <tr key={u.id}>
                <td className="py-2.5"><span className="font-medium text-fg">{u.name}</span><span className="block text-muted">{u.email}</span></td>
                <td>{u.emailVerified ? "Yes" : "No"}</td>
                <td>
                  {subscriptions ? (
                    <select aria-label={`Plan for ${u.email}`} className="h-9 rounded-md border border-line-strong bg-surface px-2" value={u.subscription?.plan ?? "personal"} onChange={(e) => void patch({ id: u.id, plan: e.target.value })}>
                      <option value="personal">Personal (free)</option>
                      <option value="organisation">Organisation</option>
                    </select>
                  ) : (
                    <select aria-label={`Role for ${u.email}`} className="h-9 rounded-md border border-line-strong bg-surface px-2" value={u.role} onChange={(e) => void patch({ id: u.id, role: e.target.value })}>
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  )}
                </td>
                <td>{u.banned ? <Badge tone="error">Banned</Badge> : <Badge tone="success">Active</Badge>}</td>
                <td className="text-right">{!subscriptions && <Button size="sm" variant="ghost" onClick={() => void patch({ id: u.id, banned: !u.banned })}>{u.banned ? "Unban" : "Ban"}</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------- Providers ----------
interface ProviderRow { id: string; kind: "openai" | "gemini" | "custom"; label: string; enabled: boolean; baseUrl: string | null; model: string | null; priority: number; monthlyLimitUsd: number; pricePer1kTokensUsd: number; keyPreview: string | null; spentThisMonthUsd: number; lastTestOk: boolean | null; lastTestAt: string | null }
interface ProvidersResp { mode: "FREE" | "PAID" | "AUTO"; kinds: { kind: ProviderRow["kind"]; label: string; defaultModel: string; defaultBaseUrl?: string }[]; providers: ProviderRow[]; secretsConfigured: boolean }

function ProviderForm({ initial, kinds, onSaved }: { initial?: ProviderRow; kinds: ProvidersResp["kinds"]; onSaved: () => void }) {
  const [kind, setKind] = useState<ProviderRow["kind"]>(initial?.kind ?? "openai");
  const def = kinds.find((k) => k.kind === kind);
  const [f, setF] = useState({
    id: initial?.id ?? "",
    label: initial?.label ?? def?.label ?? "",
    enabled: initial?.enabled ?? false,
    apiKey: "",
    baseUrl: initial?.baseUrl ?? def?.defaultBaseUrl ?? "",
    model: initial?.model ?? def?.defaultModel ?? "",
    priority: initial?.priority ?? 100,
    monthlyLimitUsd: initial?.monthlyLimitUsd ?? 0,
    pricePer1kTokensUsd: initial?.pricePer1kTokensUsd ?? 0,
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setMsg(null);
        const id = f.id || f.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || kind;
        const r = await fetch("/api/admin/providers", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: { ...f, id, kind, apiKey: f.apiKey || undefined } }) });
        setSaving(false);
        if (!r.ok) return setMsg((await r.json().catch(() => ({ error: "Failed" }))).error ?? "Failed");
        set({ apiKey: "" });
        setMsg("Saved. The key is encrypted on the server and never shown again.");
        onSaved();
      }}
    >
      {!initial && (
        <Field label="Provider" htmlFor="p-kind">
          <select id="p-kind" className="h-11 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3" value={kind} onChange={(e) => { const k = e.target.value as ProviderRow["kind"]; setKind(k); const d = kinds.find((x) => x.kind === k); set({ label: d?.label ?? "", baseUrl: d?.defaultBaseUrl ?? "", model: d?.defaultModel ?? "" }); }}>
            {kinds.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
          </select>
        </Field>
      )}
      <Field label="Name" htmlFor={`p-label-${f.id}`}><Input id={`p-label-${f.id}`} value={f.label} onChange={(e) => set({ label: e.target.value })} required /></Field>
      <Field label={initial?.keyPreview ? `API key (saved: ${initial.keyPreview}; leave empty to keep)` : "API key"} htmlFor={`p-key-${f.id}`}>
        <Input id={`p-key-${f.id}`} type="password" autoComplete="off" value={f.apiKey} onChange={(e) => set({ apiKey: e.target.value })} placeholder="Paste key" />
      </Field>
      <Field label="Model" htmlFor={`p-model-${f.id}`}><Input id={`p-model-${f.id}`} value={f.model} onChange={(e) => set({ model: e.target.value })} /></Field>
      <Field label="Base URL" htmlFor={`p-url-${f.id}`}><Input id={`p-url-${f.id}`} value={f.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://…" /></Field>
      <Field label="Monthly spending limit (USD)" htmlFor={`p-lim-${f.id}`} hint="0 = never used. Calls stop when the limit is reached."><Input id={`p-lim-${f.id}`} type="number" min={0} step="0.5" value={f.monthlyLimitUsd} onChange={(e) => set({ monthlyLimitUsd: Number(e.target.value) })} /></Field>
      <Field label="Price per 1,000 tokens (USD)" htmlFor={`p-price-${f.id}`} hint="From your provider's price list; used to track spend."><Input id={`p-price-${f.id}`} type="number" min={0} step="0.0001" value={f.pricePer1kTokensUsd} onChange={(e) => set({ pricePer1kTokensUsd: Number(e.target.value) })} /></Field>
      <Field label="Priority (lower runs first)" htmlFor={`p-pri-${f.id}`}><Input id={`p-pri-${f.id}`} type="number" min={0} max={1000} value={f.priority} onChange={(e) => set({ priority: Number(e.target.value) })} /></Field>
      <label className="flex items-center gap-2 text-sm text-fg sm:col-span-2"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={f.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Enabled</label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" loading={saving}><KeyRound /> Save provider</Button>
        {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
      </div>
    </form>
  );
}

export function AdminProviders() {
  const { data, error, reload } = useApi<ProvidersResp>("/api/admin/providers");
  const [adding, setAdding] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [testMsg, setTestMsg] = useState<Record<string, string>>({});
  if (!data) return <p className="text-sm text-muted">{error ?? "Loading…"}</p>;
  const setMode = async (mode: ProvidersResp["mode"]) => {
    await fetch("/api/admin/providers", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
    void reload();
  };
  return (
    <div className="grid gap-5">
      {!data.secretsConfigured && <p role="alert" className="rounded-[var(--radius-card)] border border-warning/40 bg-warning-soft p-4 text-sm text-fg">SECRETS_KEY isn&apos;t set on the server, so API keys can&apos;t be saved yet. Add a 32-byte base64 key to the environment and restart.</p>}
      <Card title="Processing mode">
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Processing mode">
          {([
            { m: "FREE", t: "Free", d: "Only local, open-source processing. No provider is ever called." },
            { m: "PAID", t: "Paid", d: "Configured providers may be used, within each monthly limit." },
            { m: "AUTO", t: "Auto", d: "Free first; paid only for features without a free path, within limits." },
          ] as const).map((o) => (
            <button key={o.m} type="button" role="radio" aria-checked={data.mode === o.m} onClick={() => void setMode(o.m)} className={`rounded-xl border-2 p-4 text-left ${data.mode === o.m ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong"}`}>
              <span className="block font-semibold text-fg">{o.t}</span>
              <span className="text-sm text-muted">{o.d}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">Eye, blink, face, hand and voice control never use paid providers in any mode.</p>
      </Card>
      <Card title="Providers" action={<Button size="sm" onClick={() => setAdding((a) => !a)}>{adding ? "Close" : "Add provider"}</Button>}>
        {adding && <div className="mb-6 rounded-lg border border-line p-4"><ProviderForm kinds={data.kinds} onSaved={() => { setAdding(false); void reload(); }} /></div>}
        {data.providers.length === 0 && !adding && <p className="text-sm text-muted">No providers configured. Frha AI works fully without them.</p>}
        <ul className="grid gap-5">
          {data.providers.map((p) => (
            <li key={p.id} className="rounded-lg border border-line p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-fg">{p.label}</span>
                  <Badge tone={p.enabled ? "success" : "neutral"}>{p.enabled ? "Enabled" : "Disabled"}</Badge>
                  <Badge tone="neutral">${p.spentThisMonthUsd.toFixed(2)} of ${p.monthlyLimitUsd.toFixed(2)} this month</Badge>
                  {p.lastTestAt && (p.lastTestOk ? <span className="flex items-center gap-1 text-xs text-success-text"><CheckCircle2 className="size-3.5" aria-hidden /> Test passed</span> : <span className="flex items-center gap-1 text-xs text-error-text"><XCircle className="size-3.5" aria-hidden /> Test failed</span>)}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={!p.keyPreview} loading={testing === p.id} onClick={async () => { setTesting(p.id); const r = await fetch(`/api/admin/providers/${p.id}/test`, { method: "POST" }); const j = (await r.json()) as { message: string }; setTestMsg((m) => ({ ...m, [p.id]: j.message })); setTesting(null); void reload(); }}><Plug /> Test (uses a few tokens)</Button>
                  <Button size="sm" variant="ghost" aria-label={`Delete ${p.label}`} onClick={async () => { await fetch(`/api/admin/providers?id=${p.id}`, { method: "DELETE" }); void reload(); }}><Trash2 /></Button>
                </div>
              </div>
              {testMsg[p.id] && <p role="status" className="mb-3 text-sm text-muted">{testMsg[p.id]}</p>}
              <ProviderForm initial={p} kinds={data.kinds} onSaved={() => void reload()} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ---------- Usage ----------
export function AdminUsage() {
  const { data, error } = useApi<{ since: string; byProvider: { providerId: string | null; _sum: { units: number | null; costUsd: number | null }; _count: { _all: number } }[]; failures: number }>("/api/admin/usage");
  if (!data) return <p className="text-sm text-muted">{error ?? "Loading…"}</p>;
  return (
    <Card title="API usage, last 30 days">
      {data.byProvider.length === 0 ? <p className="text-sm text-muted">No provider calls yet.</p> : (
        <table className="w-full text-left text-sm">
          <thead className="text-muted"><tr><th className="py-2 font-medium">Provider</th><th className="font-medium">Calls</th><th className="font-medium">Tokens</th><th className="font-medium">Estimated cost</th></tr></thead>
          <tbody className="divide-y divide-line">
            {data.byProvider.map((r) => (
              <tr key={r.providerId ?? "none"}><td className="py-2 text-fg">{r.providerId ?? "(deleted)"}</td><td className="tabular-nums">{r._count._all}</td><td className="tabular-nums">{r._sum.units ?? 0}</td><td className="tabular-nums">${(r._sum.costUsd ?? 0).toFixed(4)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-4 text-sm text-muted">Failed calls: {data.failures}</p>
    </Card>
  );
}

// ---------- Settings ----------
export function AdminSettings() {
  const { data, error, reload } = useApi<{ flags: { key: string; label: string; enabled: boolean }[] }>("/api/admin/settings");
  if (!data) return <p className="text-sm text-muted">{error ?? "Loading…"}</p>;
  return (
    <Card title="Feature availability">
      <ul className="grid gap-3">
        {data.flags.map((f) => (
          <li key={f.key}>
            <label className="flex items-center gap-3 text-sm text-fg">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={f.enabled} onChange={async (e) => { await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: f.key, enabled: e.target.checked }) }); void reload(); }} />
              {f.label}
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">Security: passwords are hashed by Better Auth; sessions use secure HTTP-only cookies; API keys are AES-256-GCM encrypted; all admin changes are audit-logged.</p>
    </Card>
  );
}

// ---------- Logs ----------
export function AdminLogs() {
  const { data, error, reload } = useApi<{ logs: { id: string; action: string; target: string | null; meta: unknown; createdAt: string; actor: { email: string } | null }[] }>("/api/admin/logs");
  return (
    <Card title="Audit log" action={<Button size="sm" variant="ghost" onClick={() => void reload()} aria-label="Refresh"><RefreshCw /></Button>}>
      {!data ? <p className="text-sm text-muted">{error ?? "Loading…"}</p> : data.logs.length === 0 ? <p className="text-sm text-muted">No events yet.</p> : (
        <ol className="divide-y divide-line text-sm">
          {data.logs.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span><span className="font-medium text-fg">{l.action}</span>{l.target && <span className="text-muted"> · {l.target}</span>}{l.actor && <span className="text-muted"> · by {l.actor.email}</span>}</span>
              <span className="tabular-nums text-muted">{new Date(l.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
