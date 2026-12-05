import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getBackend, type Backend } from '../lib/backend';
import type { OrgUsage, Profile } from '../lib/types';
import { timeAgo } from '../lib/util';
import Login from '../app/Login';
import { Splash } from '../app/Gate';
import { Btn, Section, inputCls } from '../admin/ui';
import { BrandLockup } from '../app/Brand';
import { Building2, KeyRound, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react';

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
    <div className="light-app min-h-dvh">
      <header className="flex items-center gap-4 border-b border-slate-200 bg-white px-6 py-3">
        <Link to="/"><BrandLockup size={36} /></Link>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"><ShieldCheck size={12} />Super-admin</span>
        <div className="ml-auto flex gap-3 text-sm">
          <Link to="/admin" className="text-slate-500 hover:text-slate-900">Dashboard</Link>
          <button className="text-slate-500 hover:text-slate-900" onClick={async () => { await backend.signOut(); location.reload(); }}>Sign out</button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <Section icon={UserPlus} title="Create a client" desc="Public sign-up is off; this is the only way logins are created.">
          <form onSubmit={create} className="grid gap-3 md:grid-cols-2">
            <input className={inputCls} required placeholder="Organisation name" value={form.org_name} onChange={(e) => setForm({ ...form, org_name: e.target.value })} />
            <input className={inputCls} required type="email" placeholder="Owner email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <div className="flex gap-2">
              <input className={`${inputCls} font-mono`} required minLength={8} placeholder="Temporary password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <Btn icon={KeyRound} onClick={() => setForm({ ...form, password: genPw() })}>Generate</Btn>
            </div>
            <div className="flex gap-2">
              <label className="flex-1 text-xs text-slate-500">Plan expiry<input type="date" className={`${inputCls} mt-1`} value={form.plan_expires_at} onChange={(e) => setForm({ ...form, plan_expires_at: e.target.value })} /></label>
              <label className="w-28 text-xs text-slate-500">Max sites<input type="number" min={1} max={100} className={`${inputCls} mt-1`} value={form.max_sites} onChange={(e) => setForm({ ...form, max_sites: Number(e.target.value) })} /></label>
            </div>
            <div className="flex items-center gap-4 md:col-span-2">
              <Btn kind="primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create client'}</Btn>
              {msg && <span className="text-sm text-slate-600">{msg}</span>}
            </div>
          </form>
        </Section>

        <Section icon={Building2} title="Clients" right={<Btn small icon={RefreshCw} onClick={load}>Refresh</Btn>}>
          {!orgs ? <div className="text-slate-400">Loading…</div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-400">
                  <tr><th className="py-2 pr-4">Client</th><th className="pr-4">Status</th><th className="pr-4">Expires</th><th className="pr-4">Sites</th><th className="pr-4">Reviews this month</th><th className="pr-4">Last activity</th><th /></tr>
                </thead>
                <tbody>
                  {orgs.map((o) => {
                    const expired = o.org.plan_expires_at && new Date(o.org.plan_expires_at) < new Date();
                    return (
                      <tr key={o.org.id} className="border-t border-slate-100 align-top">
                        <td className="py-3 pr-4"><div className="font-medium text-slate-900">{o.org.name}</div><div className="text-xs text-slate-400">{o.owner_email ?? '—'}</div></td>
                        <td className="py-3 pr-4">
                          <span className={`rounded-full px-2 py-0.5 text-xs ${!o.org.active ? 'bg-red-100 text-red-700' : expired ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                            {!o.org.active ? 'disabled' : expired ? 'expired' : 'active'}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <input type="date" className="rounded border border-slate-200 bg-white px-2 py-1 text-xs" defaultValue={o.org.plan_expires_at?.slice(0, 10) ?? ''}
                            onBlur={(e) => update(o.org.id, { plan_expires_at: e.target.value ? new Date(`${e.target.value}T23:59:59`).toISOString() : null })} />
                        </td>
                        <td className="py-3 pr-4">
                          {o.sites} / <input type="number" min={1} className="w-14 rounded border border-slate-200 bg-white px-1 py-0.5 text-xs" defaultValue={o.org.max_sites} onBlur={(e) => Number(e.target.value) !== o.org.max_sites && update(o.org.id, { max_sites: Number(e.target.value) })} />
                        </td>
                        <td className="py-3 pr-4">{o.reviews_this_month}</td>
                        <td className="py-3 pr-4 text-slate-500">{timeAgo(o.last_activity)}</td>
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
