import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getBackend, type Backend } from '../lib/backend';
import type { OrgUsage, Profile } from '../lib/types';
import { timeAgo } from '../lib/util';
import Login from '../app/Login';
import { Splash } from '../app/Gate';
import { Btn, Section, inputCls } from '../admin/ui';

export default function Super() {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const refresh = useCallback(() => { getBackend().then(async (b) => { setBackend(b); setProfile(await b.me().catch(() => null)); }); }, []);
  useEffect(refresh, [refresh]);

  if (!backend || profile === undefined) return <Splash text="Loading…" />;
  if (!profile) return <Login backend={backend} title="Super-admin console" onDone={refresh} />;
  if (profile.role !== 'superadmin') return (
    <Splash big text="Not allowed" sub="This console is only for the super-admin." />
  );
  return <Console backend={backend} />;
}

function Console({ backend }: { backend: Backend }) {
  const [orgs, setOrgs] = useState<OrgUsage[] | null>(null);
  const [form, setForm] = useState({ org_name: '', email: '', password: '', plan_expires_at: '', max_sites: 1 });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => { try { setOrgs(await backend.listOrgs()); } catch (e) { setMsg((e as Error).message); } }, [backend]);
  useEffect(() => { load(); }, [load]);

  const genPw = () => {
    const a = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const r = crypto.getRandomValues(new Uint32Array(12));
    return Array.from(r, (x) => a[x % a.length]).join('');
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      await backend.createClient({ ...form, plan_expires_at: form.plan_expires_at ? new Date(`${form.plan_expires_at}T23:59:59`).toISOString() : null });
      setMsg(`Created. Give the client: ${form.email} / ${form.password}`);
      setForm({ org_name: '', email: '', password: '', plan_expires_at: '', max_sites: 1 });
      load();
    } catch (x) { setMsg((x as Error).message); } finally { setBusy(false); }
  };

  const update = async (orgId: string, patch: { active?: boolean; plan_expires_at?: string | null; max_sites?: number }) => {
    try { await backend.setClientStatus(orgId, patch); load(); } catch (e) { alert((e as Error).message); }
  };

  const reset = async (o: OrgUsage) => {
    if (!o.owner_id) return;
    const pw = prompt(`New temporary password for ${o.owner_email}`, genPw());
    if (!pw) return;
    try { await backend.resetPassword(o.owner_id, pw); alert(`Password reset. Give the client: ${o.owner_email} / ${pw}`); } catch (e) { alert((e as Error).message); }
  };

  return (
    <div className="min-h-dvh bg-[#0b0b0f] text-white">
      <header className="flex items-center gap-4 border-b border-white/10 px-6 py-3">
        <Link to="/" className="font-hand text-3xl font-bold">Paper Toss</Link>
        <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs text-amber-200">super-admin</span>
        <div className="ml-auto flex gap-3 text-sm">
          <Link to="/admin" className="text-white/60 hover:text-white">Dashboard</Link>
          <button className="text-white/60 hover:text-white" onClick={async () => { await backend.signOut(); location.reload(); }}>Sign out</button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <Section title="Create a client" desc="Public sign-up is off; this is the only way logins are created.">
          <form onSubmit={create} className="grid gap-3 md:grid-cols-2">
            <input className={inputCls} required placeholder="Organisation name" value={form.org_name} onChange={(e) => setForm({ ...form, org_name: e.target.value })} />
            <input className={inputCls} required type="email" placeholder="Owner email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <div className="flex gap-2">
              <input className={`${inputCls} font-mono`} required minLength={8} placeholder="Temporary password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <Btn onClick={() => setForm({ ...form, password: genPw() })}>Generate</Btn>
            </div>
            <div className="flex gap-2">
              <label className="flex-1 text-xs text-white/50">Plan expiry<input type="date" className={`${inputCls} mt-1`} value={form.plan_expires_at} onChange={(e) => setForm({ ...form, plan_expires_at: e.target.value })} /></label>
              <label className="w-28 text-xs text-white/50">Max sites<input type="number" min={1} max={100} className={`${inputCls} mt-1`} value={form.max_sites} onChange={(e) => setForm({ ...form, max_sites: Number(e.target.value) })} /></label>
            </div>
            <div className="flex items-center gap-4 md:col-span-2">
              <Btn kind="primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create client'}</Btn>
              {msg && <span className="text-sm text-white/70">{msg}</span>}
            </div>
          </form>
        </Section>

        <Section title="Clients" right={<Btn small onClick={load}>Refresh</Btn>}>
          {!orgs ? <div className="text-white/40">Loading…</div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-white/40">
                  <tr><th className="py-2 pr-4">Client</th><th className="pr-4">Status</th><th className="pr-4">Expires</th><th className="pr-4">Sites</th><th className="pr-4">Reviews this month</th><th className="pr-4">Last activity</th><th /></tr>
                </thead>
                <tbody>
                  {orgs.map((o) => {
                    const expired = o.org.plan_expires_at && new Date(o.org.plan_expires_at) < new Date();
                    return (
                      <tr key={o.org.id} className="border-t border-white/5 align-top">
                        <td className="py-3 pr-4"><div className="font-medium">{o.org.name}</div><div className="text-xs text-white/40">{o.owner_email ?? '—'}</div></td>
                        <td className="py-3 pr-4">
                          <span className={`rounded-full px-2 py-0.5 text-xs ${!o.org.active ? 'bg-red-500/15 text-red-300' : expired ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                            {!o.org.active ? 'disabled' : expired ? 'expired' : 'active'}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <input type="date" className="rounded border border-white/10 bg-black/30 px-2 py-1 text-xs" defaultValue={o.org.plan_expires_at?.slice(0, 10) ?? ''}
                            onBlur={(e) => update(o.org.id, { plan_expires_at: e.target.value ? new Date(`${e.target.value}T23:59:59`).toISOString() : null })} />
                        </td>
                        <td className="py-3 pr-4">
                          {o.sites} / <input type="number" min={1} className="w-14 rounded border border-white/10 bg-black/30 px-1 py-0.5 text-xs" defaultValue={o.org.max_sites} onBlur={(e) => Number(e.target.value) !== o.org.max_sites && update(o.org.id, { max_sites: Number(e.target.value) })} />
                        </td>
                        <td className="py-3 pr-4">{o.reviews_this_month}</td>
                        <td className="py-3 pr-4 text-white/60">{timeAgo(o.last_activity)}</td>
                        <td className="py-3">
                          <div className="flex justify-end gap-1.5">
                            <Btn small onClick={() => reset(o)} disabled={!o.owner_id}>Reset password</Btn>
                            {o.org.active ? <Btn small kind="danger" onClick={() => update(o.org.id, { active: false })}>Disable</Btn> : <Btn small onClick={() => update(o.org.id, { active: true })}>Enable</Btn>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}
