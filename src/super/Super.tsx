import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, BarChart3, Building2, CalendarClock, Check, ChevronRight, Copy, KeyRound, LayoutDashboard, LogOut, MapPin, Minus,
  MessageSquareText, Pencil, Plus, Power, Radio, RefreshCw, Search, ShieldCheck, Tablet, UserPlus, Users, X, type LucideIcon,
} from 'lucide-react';
import { getBackend, type Backend } from '../lib/backend';
import type { ClientStats, Profile, SuperOverview } from '../lib/types';
import { timeAgo } from '../lib/util';
import Login from '../app/Login';
import { Splash } from '../app/Gate';
import { Badge, Btn, Callout, Empty, Section, Segmented, inputCls } from '../admin/ui';
import { BarChart, Kpi } from '../admin/Overview';
import { BrandLockup, BrandMark } from '../app/Brand';

export default function Super() {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const refresh = useCallback(() => { getBackend().then(async (b) => { setBackend(b); setProfile(await b.me().catch(() => null)); }); }, []);
  useEffect(refresh, [refresh]);

  if (!backend || profile === undefined) return <Splash text="Loading…" />;
  if (!profile) return <Login backend={backend} title="Super-admin console" onDone={refresh} />;
  if (profile.role !== 'superadmin') return <Splash big text="Not allowed" sub="This console is only for the super-admin." />;
  return <Console backend={backend} />;
}

// ---------------------------------------------------------------- helpers
const DAY = 86_400_000;
type Status = 'active' | 'expiring' | 'expired' | 'disabled';
type Tone = 'red' | 'amber' | 'slate';
const daysLeft = (c: ClientStats) => (c.org.plan_expires_at ? Math.ceil((new Date(c.org.plan_expires_at).getTime() - Date.now()) / DAY) : null);
function statusOf(c: ClientStats): Status {
  if (!c.org.active) return 'disabled';
  const d = daysLeft(c);
  if (d != null && d < 0) return 'expired';
  if (d != null && d <= 30) return 'expiring';
  return 'active';
}
const STATUS: Record<Status, { label: string; tone: 'green' | 'amber' | 'red' | 'slate'; bar: string }> = {
  active: { label: 'Active', tone: 'green', bar: 'bg-emerald-500' },
  expiring: { label: 'Expiring soon', tone: 'amber', bar: 'bg-amber-400' },
  expired: { label: 'Expired', tone: 'red', bar: 'bg-red-500' },
  disabled: { label: 'Disabled', tone: 'slate', bar: 'bg-slate-400' },
};
const STATUSES: Status[] = ['active', 'expiring', 'expired', 'disabled'];
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No expiry');
const endOfDay = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 59, 0); return x.toISOString(); };
const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : null);
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const initials = (s: string) => s.trim().slice(0, 2).toUpperCase();
function genPw() {
  const a = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(12)), (x) => a[x % a.length]).join('');
}

function attentionOf(c: ClientStats): { icon: LucideIcon; text: string; tone: Tone }[] {
  const out: { icon: LucideIcon; text: string; tone: Tone }[] = [];
  const s = statusOf(c), d = daysLeft(c);
  if (s === 'expired') out.push({ icon: CalendarClock, text: `Plan ended ${-d!} day${d === -1 ? '' : 's'} ago`, tone: 'red' });
  if (s === 'expiring') out.push({ icon: CalendarClock, text: d === 0 ? 'Plan ends today' : `Plan ends in ${d} day${d === 1 ? '' : 's'}`, tone: 'amber' });
  if (s === 'disabled') return out;
  if (c.sites >= c.org.max_sites) out.push({ icon: MapPin, text: `Using all ${c.org.max_sites} site${c.org.max_sites === 1 ? '' : 's'}`, tone: 'slate' });
  if (c.devices === 0) out.push({ icon: Tablet, text: 'No tablet or TV connected yet', tone: 'slate' });
  else if (!c.last_activity || Date.now() - new Date(c.last_activity).getTime() > 14 * DAY) out.push({ icon: Radio, text: 'No activity for 14+ days', tone: 'amber' });
  return out;
}

// ---------------------------------------------------------------- console
type Tab = 'overview' | 'clients';

function Console({ backend }: { backend: Backend }) {
  const [data, setData] = useState<SuperOverview | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await backend.superOverview()); setErr(''); } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }, [backend]);
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]);

  const open = data?.clients.find((c) => c.org.id === openId) ?? null;
  const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'clients', label: 'Clients', icon: Building2 }];

  return (
    <div className="light-app min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden sm:block"><BrandLockup size={34} /></span>
            <span className="sm:hidden"><BrandMark /></span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"><ShieldCheck size={12} />Super-admin</span>
          </div>
          <nav className="order-last flex w-full gap-1 md:order-none md:w-auto">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${tab === t.id ? 'bg-brand/10 text-brand' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                <t.icon size={16} />{t.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Btn small icon={RefreshCw} title="Refresh" onClick={load} disabled={loading}><span className="hidden sm:inline">{loading ? 'Updating…' : 'Refresh'}</span></Btn>
            <Btn small kind="primary" icon={UserPlus} title="New client" onClick={() => setCreating(true)}><span className="hidden sm:inline">New client</span></Btn>
            <Btn small kind="ghost" icon={LogOut} title="Sign out" onClick={async () => { await backend.signOut(); location.reload(); }}><span className="hidden sm:inline">Sign out</span></Btn>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {err && <Callout tone="warn" title="Could not load the dashboard">{err}</Callout>}
        {!data && !err && <div className="py-20 text-center text-slate-400">Loading…</div>}
        {data && tab === 'overview' && <OverviewTab data={data} onOpen={setOpenId} onCreate={() => setCreating(true)} onAll={() => setTab('clients')} />}
        {data && tab === 'clients' && <ClientsTab data={data} onOpen={setOpenId} onCreate={() => setCreating(true)} />}
        {data && <p className="text-center text-xs text-slate-400">Updated {timeAgo(data.generated_at)} · refreshes every minute</p>}
      </main>

      {open && <ClientDrawer key={open.org.id} c={open} backend={backend} onClose={() => setOpenId(null)} onChanged={load} />}
      {creating && <NewClient backend={backend} onClose={() => setCreating(false)} onCreated={load} />}
    </div>
  );
}

// ---------------------------------------------------------------- overview
function OverviewTab({ data, onOpen, onCreate, onAll }: { data: SuperOverview; onOpen: (id: string) => void; onCreate: () => void; onAll: () => void }) {
  const cs = data.clients;
  const t = useMemo(() => {
    const by = (s: Status) => cs.filter((c) => statusOf(c) === s).length;
    const live = cs.filter((c) => c.org.active);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    return {
      total: cs.length, count: { active: by('active'), expiring: by('expiring'), expired: by('expired'), disabled: by('disabled') } as Record<Status, number>,
      used: live.reduce((a, c) => a + c.sites, 0), allotted: live.reduce((a, c) => a + c.org.max_sites, 0),
      r30: cs.reduce((a, c) => a + c.reviews_30d, 0), rPrev: cs.reduce((a, c) => a + c.reviews_prev_30d, 0), rAll: cs.reduce((a, c) => a + c.reviews_total, 0),
      online: cs.reduce((a, c) => a + c.devices_online, 0), devices: cs.reduce((a, c) => a + c.devices, 0),
      newThisMonth: cs.filter((c) => c.org.created_at && new Date(c.org.created_at) >= monthStart).length,
    };
  }, [cs]);
  const top = [...cs].sort((a, b) => b.reviews_30d - a.reviews_30d).slice(0, 6);
  const topMax = Math.max(1, ...top.map((c) => c.reviews_30d));
  const rank: Record<Tone, number> = { red: 0, amber: 1, slate: 2 };
  const attention = cs.flatMap((c) => attentionOf(c).map((a) => ({ c, ...a }))).sort((a, b) => rank[a.tone] - rank[b.tone]);

  if (!cs.length) return (
    <Section title="No clients yet">
      <Empty icon={Building2} title="Create your first client">Each client gets its own login, sites and dashboard.</Empty>
      <div className="mt-4 flex justify-center"><Btn kind="primary" icon={UserPlus} onClick={onCreate}>New client</Btn></div>
    </Section>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Overview</h1>
        <p className="mt-1 text-sm text-slate-500">All clients, sites and devices at a glance.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi icon={Building2} label="Clients" value={String(t.total)} sub={`${t.count.active + t.count.expiring} active · ${t.newThisMonth} new this month`} />
        <Kpi icon={MapPin} label="Sites in use" value={String(t.used)} extra={<span className="text-sm text-slate-400">of {t.allotted} allotted</span>} bar={t.allotted ? t.used / t.allotted : 0} />
        <Kpi icon={MessageSquareText} label="Reviews · 30 days" value={t.r30.toLocaleString()} delta={pct(t.r30, t.rPrev)} sub={`${t.rAll.toLocaleString()} all time`} />
        <Kpi icon={Radio} label="Devices online" value={String(t.online)} extra={<span className="text-sm text-slate-400">of {t.devices}</span>} sub="Seen in the last 10 minutes" />
        <Kpi icon={CalendarClock} label="Plans to renew" value={String(t.count.expiring + t.count.expired)} sub={`${t.count.expiring} within 30 days · ${t.count.expired} expired`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section icon={BarChart3} title="Reviews per day" desc="Every client, last 30 days.">
          <BarChart height={200} data={data.daily.map((d) => ({ label: dayLabel(d.day), value: d.reviews }))} every={5} />
        </Section>
        <Section icon={Users} title="Plan status" desc={`${t.total} client${t.total === 1 ? '' : 's'}`}>
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
            {STATUSES.map((s) => t.count[s] ? <div key={s} className={STATUS[s].bar} style={{ width: `${(t.count[s] / t.total) * 100}%` }} title={`${STATUS[s].label}: ${t.count[s]}`} /> : null)}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {STATUSES.map((s) => (
              <div key={s} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-500"><span className={`h-2.5 w-2.5 rounded-full ${STATUS[s].bar}`} />{STATUS[s].label}</div>
                <div className="mt-1 text-xl font-bold text-slate-900">{t.count[s]}</div>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={MessageSquareText} title="Most active clients" desc="Reviews in the last 30 days." right={<Btn small kind="ghost" onClick={onAll}>All clients</Btn>}>
          <div className="space-y-3">
            {top.map((c) => (
              <button key={c.org.id} onClick={() => onOpen(c.org.id)} className="block w-full text-left">
                <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-slate-800">{c.org.name}</span>
                  <span className="shrink-0 tabular-nums text-slate-500">{c.reviews_30d.toLocaleString()}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand" style={{ width: `${(c.reviews_30d / topMax) * 100}%` }} /></div>
              </button>
            ))}
          </div>
        </Section>
        <Section icon={AlertTriangle} title="Needs attention" desc="Plans to renew, clients out of sites, quiet devices.">
          {attention.length === 0 ? <Empty icon={Check} title="All good">Nothing needs your attention right now.</Empty> : (
            <div className="-mx-2 max-h-[340px] space-y-1 overflow-y-auto">
              {attention.map((a, i) => (
                <button key={i} onClick={() => onOpen(a.c.org.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${a.tone === 'red' ? 'bg-red-50 text-red-600' : a.tone === 'amber' ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}`}><a.icon size={16} /></span>
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-800">{a.c.org.name}</div><div className="truncate text-xs text-slate-500">{a.text}</div></div>
                  <ChevronRight size={16} className="text-slate-300" />
                </button>
              ))}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- clients table
function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-7 w-24 items-end gap-px">
      {values.map((v, i) => <div key={i} className="flex-1 rounded-sm bg-brand/70" style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 1, opacity: v ? 1 : 0.25 }} />)}
    </div>
  );
}

function SitesBar({ used, max }: { used: number; max: number }) {
  return (
    <div className="w-28">
      <div className="text-sm tabular-nums text-slate-700"><b className="font-semibold">{used}</b> <span className="text-slate-400">of {max}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${used >= max ? 'bg-amber-400' : 'bg-brand'}`} style={{ width: `${Math.min(1, used / max) * 100}%` }} /></div>
    </div>
  );
}

function ClientsTab({ data, onOpen, onCreate }: { data: SuperOverview; onOpen: (id: string) => void; onCreate: () => void }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState<'all' | Status>('all');
  const list = data.clients.filter((c) => (f === 'all' || statusOf(c) === f) && `${c.org.name} ${c.owner_email ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (s: Status) => data.clients.filter((c) => statusOf(c) === s).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Clients</h1>
          <p className="mt-1 text-sm text-slate-500">Click a client to manage their plan, site allowance and login.</p>
        </div>
        <span className="hidden sm:block"><Btn kind="primary" icon={UserPlus} onClick={onCreate}>New client</Btn></span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={`${inputCls} pl-9`} placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Segmented value={f} onChange={setF} options={[
          { value: 'all', label: `All ${data.clients.length}` }, { value: 'active', label: `Active ${count('active')}` }, { value: 'expiring', label: `Expiring ${count('expiring')}` },
          { value: 'expired', label: `Expired ${count('expired')}` }, { value: 'disabled', label: `Disabled ${count('disabled')}` },
        ]} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {list.map((c) => {
          const s = statusOf(c), d = daysLeft(c);
          return (
            <button key={c.org.id} onClick={() => onOpen(c.org.id)} className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,.04)] active:bg-slate-50">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-sm font-bold text-brand">{initials(c.org.name)}</span>
                <div className="min-w-0 flex-1"><div className="truncate font-semibold text-slate-900">{c.org.name}</div><div className="truncate text-xs text-slate-500">{c.owner_email ?? 'No login'}</div></div>
                <Badge tone={STATUS[s].tone}>{STATUS[s].label}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><div className="text-xs text-slate-400">Plan ends</div><div className="text-slate-700">{fmtDate(c.org.plan_expires_at)}</div>{d != null && <div className={`text-xs ${d < 0 ? 'text-red-600' : d <= 30 ? 'text-amber-600' : 'text-slate-400'}`}>{d < 0 ? `${-d} days ago` : `${d} days left`}</div>}</div>
                <div><div className="text-xs text-slate-400">Sites</div><SitesBar used={c.sites} max={c.org.max_sites} /></div>
                <div><div className="text-xs text-slate-400">Devices</div><div className="flex items-center gap-1.5 text-slate-700"><span className={`h-2 w-2 rounded-full ${c.devices_online ? 'bg-emerald-500' : 'bg-slate-300'}`} />{c.devices_online} of {c.devices} online</div></div>
                <div><div className="text-xs text-slate-400">Reviews · 30 days</div><div className="flex items-center gap-2"><b className="tabular-nums text-slate-800">{c.reviews_30d}</b><Spark values={c.daily} /></div></div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500"><span>Last activity {timeAgo(c.last_activity)}</span><span className="inline-flex items-center gap-1 font-semibold text-brand">Manage<ChevronRight size={14} /></span></div>
            </button>
          );
        })}
        {list.length === 0 && <div className="sm:col-span-2"><Empty icon={Search} title="No clients match">Try another search or filter.</Empty></div>}
      </div>
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,.04)] lg:block">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium uppercase tracking-wider text-slate-400">
            <tr><th className="px-5 py-3">Client</th><th className="px-3">Status</th><th className="px-3">Plan ends</th><th className="px-3">Sites</th><th className="px-3">Devices</th><th className="px-3">Reviews · 30 days</th><th className="px-3">Last activity</th><th /></tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const s = statusOf(c), d = daysLeft(c);
              return (
                <tr key={c.org.id} onClick={() => onOpen(c.org.id)} className="cursor-pointer border-t border-slate-100 transition hover:bg-brand/[0.03]">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-sm font-bold text-brand">{initials(c.org.name)}</span>
                      <div className="min-w-0"><div className="truncate font-semibold text-slate-900">{c.org.name}</div><div className="truncate text-xs text-slate-500">{c.owner_email ?? 'No login'}</div></div>
                    </div>
                  </td>
                  <td className="px-3"><Badge tone={STATUS[s].tone}>{STATUS[s].label}</Badge></td>
                  <td className="px-3"><div className="text-slate-700">{fmtDate(c.org.plan_expires_at)}</div>{d != null && <div className={`text-xs ${d < 0 ? 'text-red-600' : d <= 30 ? 'text-amber-600' : 'text-slate-400'}`}>{d < 0 ? `${-d} days ago` : `${d} days left`}</div>}</td>
                  <td className="px-3"><SitesBar used={c.sites} max={c.org.max_sites} /></td>
                  <td className="px-3"><div className="flex items-center gap-1.5 text-slate-700"><span className={`h-2 w-2 rounded-full ${c.devices_online ? 'bg-emerald-500' : 'bg-slate-300'}`} />{c.devices_online} <span className="text-slate-400">of {c.devices} online</span></div></td>
                  <td className="px-3"><div className="flex items-center gap-3"><span className="w-10 font-semibold tabular-nums text-slate-800">{c.reviews_30d}</span><Spark values={c.daily} /></div></td>
                  <td className="px-3 text-slate-500">{timeAgo(c.last_activity)}</td>
                  <td className="px-4 text-right"><span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">Manage<ChevronRight size={14} /></span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <div className="p-8"><Empty icon={Search} title="No clients match">Try another search or filter.</Empty></div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- client drawer
function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <Btn small icon={ok ? Check : Copy} onClick={() => { navigator.clipboard?.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); }}>{ok ? 'Copied' : 'Copy'}</Btn>;
}

function Block({ icon: Icon, title, children, right }: { icon: LucideIcon; title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Icon size={16} className="text-brand" />{title}</h3>{right}</div>
      {children}
    </div>
  );
}

type Patch = { active?: boolean; plan_expires_at?: string | null; max_sites?: number };

function ClientDrawer({ c, backend, onClose, onChanged }: { c: ClientStats; backend: Backend; onClose: () => void; onChanged: () => Promise<void> | void }) {
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [name, setName] = useState(c.org.name);
  const [editing, setEditing] = useState(false);
  const [sites, setSites] = useState(c.org.max_sites);
  const [pw, setPw] = useState('');
  const [newPw, setNewPw] = useState<string | null>(null);
  const s = statusOf(c), d = daysLeft(c);
  const minSites = Math.max(1, c.sites);
  const trend = pct(c.reviews_30d, c.reviews_prev_30d);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  useEffect(() => setSites(c.org.max_sites), [c.org.max_sites]);

  const run = async (key: string, fn: () => Promise<void>, done: string) => {
    setBusy(key); setNote('');
    try { await fn(); await onChanged(); setNote(done); return true; } catch (e) { setNote((e as Error).message); return false; } finally { setBusy(''); }
  };
  const status = (patch: Patch, key: string, done: string) => run(key, () => backend.setClientStatus(c.org.id, patch), done);
  const extend = (months: number) => {
    const base = c.org.plan_expires_at && new Date(c.org.plan_expires_at) > new Date() ? new Date(c.org.plan_expires_at) : new Date();
    base.setMonth(base.getMonth() + months);
    status({ plan_expires_at: endOfDay(base) }, `m${months}`, `Plan extended to ${fmtDate(base.toISOString())}.`);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-2xl flex-col bg-slate-50 shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand/10 text-lg font-bold text-brand">{initials(c.org.name)}</span>
          <div className="min-w-0 flex-1">
            {editing ? (
              <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && await run('name', () => backend.renameClient(c.org.id, name.trim()), 'Name saved.')) setEditing(false); }}>
                <input autoFocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
                <Btn small kind="primary" type="submit" icon={Check} disabled={busy === 'name'}>Save</Btn>
                <Btn small kind="ghost" onClick={() => { setName(c.org.name); setEditing(false); }}>Cancel</Btn>
              </form>
            ) : (
              <div className="flex items-center gap-2"><h2 className="truncate text-xl font-bold text-slate-900">{c.org.name}</h2><button title="Rename" onClick={() => setEditing(true)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil size={15} /></button></div>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <Badge tone={STATUS[s].tone}>{STATUS[s].label}</Badge>
              <span>{c.owner_email ?? 'No login'}</span>
              {c.org.created_at && <span>Client since {fmtDate(c.org.created_at)}</span>}
              {c.owner_last_sign_in && <span>Last sign-in {timeAgo(c.owner_last_sign_in)}</span>}
            </div>
          </div>
          <button onClick={onClose} title="Close" className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {note && <Callout tone="info">{note}</Callout>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Sites', `${c.sites} / ${c.org.max_sites}`], ['Devices online', `${c.devices_online} / ${c.devices}`],
              ['Reviews · 30 days', c.reviews_30d.toLocaleString()], ['Reviews total', c.reviews_total.toLocaleString()],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3"><div className="text-xs text-slate-500">{k}</div><div className="mt-1 text-xl font-bold tabular-nums text-slate-900">{v}</div></div>
            ))}
          </div>

          <Block icon={BarChart3} title="Reviews per day · last 30 days" right={trend == null ? null : <Badge tone={trend >= 0 ? 'green' : 'red'}>{trend >= 0 ? '+' : ''}{trend.toFixed(0)}% vs previous 30 days</Badge>}>
            <BarChart height={140} every={5} data={c.daily.map((v, i) => ({ label: dayLabel(new Date(Date.now() - (c.daily.length - 1 - i) * DAY).toISOString()), value: v }))} />
          </Block>

          <Block icon={CalendarClock} title="Plan" right={c.org.active
            ? <Btn small kind="danger" icon={Power} disabled={!!busy} onClick={() => { if (confirm(`Disable ${c.org.name}? Their dashboard, tablets and TVs stop working until you enable them again. No data is deleted.`)) status({ active: false }, 'off', 'Client disabled.'); }}>Disable client</Btn>
            : <Btn small kind="primary" icon={Power} disabled={!!busy} onClick={() => status({ active: true }, 'on', 'Client enabled.')}>Enable client</Btn>}>
            <div className="flex flex-wrap items-end gap-6">
              <div>
                <div className="text-xs text-slate-500">Plan ends</div>
                <div className="mt-0.5 text-lg font-semibold text-slate-900">{fmtDate(c.org.plan_expires_at)}</div>
                {d != null && <div className={`text-xs ${d < 0 ? 'text-red-600' : d <= 30 ? 'text-amber-600' : 'text-slate-500'}`}>{d < 0 ? `Expired ${-d} days ago` : `${d} days left`}</div>}
              </div>
              <label className="text-xs text-slate-500">Set an end date
                <input key={c.org.plan_expires_at ?? 'none'} type="date" className={`${inputCls} mt-1 w-44`} defaultValue={c.org.plan_expires_at?.slice(0, 10) ?? ''}
                  onChange={(e) => { if (e.target.value) status({ plan_expires_at: endOfDay(new Date(`${e.target.value}T12:00:00`)) }, 'date', `Plan now ends ${fmtDate(`${e.target.value}T12:00:00`)}.`); }} />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {([[1, '+1 month'], [3, '+3 months'], [6, '+6 months'], [12, '+1 year']] as const).map(([m, l]) => <Btn key={m} small icon={Plus} disabled={!!busy} onClick={() => extend(m)}>{l}</Btn>)}
              <Btn small kind="ghost" disabled={!!busy || !c.org.plan_expires_at} onClick={() => status({ plan_expires_at: null }, 'none', 'Plan set to never expire.')}>No expiry</Btn>
            </div>
            <p className="mt-3 text-xs text-slate-500">Extending adds time to the current end date, or to today if the plan has already ended. When a plan ends, the client is blocked automatically.</p>
          </Block>

          <Block icon={MapPin} title="Site allowance">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center rounded-xl border border-slate-200 bg-white">
                <button className="p-2.5 text-slate-500 hover:text-slate-900 disabled:opacity-30" disabled={sites <= minSites} onClick={() => setSites((n) => Math.max(minSites, n - 1))} title="Fewer sites"><Minus size={16} /></button>
                <input type="number" min={minSites} max={100} value={sites} onChange={(e) => setSites(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} className="w-14 border-x border-slate-200 py-2 text-center text-base font-semibold tabular-nums outline-none" />
                <button className="p-2.5 text-slate-500 hover:text-slate-900 disabled:opacity-30" disabled={sites >= 100} onClick={() => setSites((n) => Math.min(100, n + 1))} title="More sites"><Plus size={16} /></button>
              </div>
              <Btn small kind="primary" icon={Check} disabled={sites === c.org.max_sites || sites < minSites || !!busy} onClick={() => status({ max_sites: sites }, 'sites', `Site allowance set to ${sites}.`)}>Save allowance</Btn>
              <span className="text-sm text-slate-500">{c.sites} in use · {Math.max(0, c.org.max_sites - c.sites)} free</span>
            </div>
            {sites < minSites && <p className="mt-2 text-xs text-red-600">The client already uses {c.sites} sites. Ask them to remove one first.</p>}
          </Block>

          <Block icon={Building2} title={`Sites (${c.site_list.length})`}>
            {c.site_list.length === 0 ? <p className="text-sm text-slate-500">No sites yet.</p> : (
              <div className="divide-y divide-slate-100">
                {c.site_list.map((x) => (
                  <div key={x.id} className="flex items-center gap-3 py-2.5">
                    <MapPin size={16} className="shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-800">{x.name}</div><div className="text-xs text-slate-500">Last activity {timeAgo(x.last_activity)}</div></div>
                    <div className="text-right text-xs text-slate-500">
                      <div><b className="text-slate-800">{x.reviews_30d}</b> reviews · 30 days</div>
                      <div className="flex items-center justify-end gap-1"><span className={`h-1.5 w-1.5 rounded-full ${x.devices_online ? 'bg-emerald-500' : 'bg-slate-300'}`} />{x.devices_online} of {x.devices} devices online</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Block>

          <Block icon={KeyRound} title="Login">
            <div className="text-sm text-slate-600">Owner login: <b className="text-slate-900">{c.owner_email ?? 'none'}</b></div>
            {c.owner_id && (
              <form className="mt-3 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); const p = pw; if (await run('pw', () => backend.resetPassword(c.owner_id!, p), 'Password reset.')) { setNewPw(p); setPw(''); } }}>
                <input className={`${inputCls} max-w-xs font-mono`} minLength={8} required placeholder="New password (8+ characters)" value={pw} onChange={(e) => setPw(e.target.value)} />
                <Btn small icon={KeyRound} onClick={() => setPw(genPw())}>Generate</Btn>
                <Btn small kind="primary" type="submit" disabled={busy === 'pw'}>Reset password</Btn>
              </form>
            )}
            {newPw && (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                <span>Send the client: <b>{c.owner_email}</b> / <code className="font-mono">{newPw}</code></span>
                <CopyBtn text={`Login: ${c.owner_email}\nPassword: ${newPw}\nDashboard: ${location.origin}/admin`} />
              </div>
            )}
          </Block>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- new client
function NewClient({ backend, onClose, onCreated }: { backend: Backend; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState(() => {
    const in1y = new Date(); in1y.setFullYear(in1y.getFullYear() + 1);
    return { org_name: '', email: '', password: genPw(), plan_expires_at: in1y.toISOString().slice(0, 10), max_sites: 1 };
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<typeof form | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      await backend.createClient({ ...form, plan_expires_at: form.plan_expires_at ? endOfDay(new Date(`${form.plan_expires_at}T12:00:00`)) : null });
      setDone(form); onCreated();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  const creds = done ? `Login: ${done.email}\nPassword: ${done.password}\nDashboard: ${location.origin}/admin` : '';
  const field = (label: string, el: React.ReactNode, hint?: string) => <label className="block"><span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>{el}{hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}</label>;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand"><UserPlus size={20} /></span>
            <div><h2 className="text-lg font-bold text-slate-900">{done ? 'Client created' : 'New client'}</h2><p className="text-xs text-slate-500">{done ? 'Send these details to the client.' : 'Creates their organisation, login and a first site.'}</p></div>
          </div>
          <button onClick={onClose} title="Close" className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        {done ? (
          <div className="space-y-4">
            <pre className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-sm text-slate-800">{creds}</pre>
            <div className="flex gap-2"><CopyBtn text={creds} /><Btn kind="primary" onClick={onClose}>Done</Btn></div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {field('Organisation name', <input autoFocus className={inputCls} required placeholder="e.g. Horizon Tech Summit" value={form.org_name} onChange={(e) => setForm({ ...form, org_name: e.target.value })} />)}
            {field('Owner email', <input className={inputCls} required type="email" placeholder="owner@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />, 'They sign in with this at /admin.')}
            {field('Temporary password', <div className="flex gap-2"><input className={`${inputCls} font-mono`} required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><Btn icon={RefreshCw} onClick={() => setForm({ ...form, password: genPw() })}>New</Btn></div>, 'They can change it later under Account.')}
            <div className="grid grid-cols-[1fr_120px] gap-3">
              {field('Plan ends', <input type="date" className={inputCls} value={form.plan_expires_at} onChange={(e) => setForm({ ...form, plan_expires_at: e.target.value })} />, 'Leave empty for no expiry.')}
              {field('Sites allowed', <input type="number" min={1} max={100} className={inputCls} value={form.max_sites} onChange={(e) => setForm({ ...form, max_sites: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} />)}
            </div>
            {err && <Callout tone="warn">{err}</Callout>}
            <div className="flex justify-end gap-2 pt-1"><Btn kind="ghost" onClick={onClose}>Cancel</Btn><Btn kind="primary" type="submit" icon={UserPlus} disabled={busy}>{busy ? 'Creating…' : 'Create client'}</Btn></div>
          </form>
        )}
      </div>
    </div>
  );
}
