import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import {
  Check, CloudOff, Download, ExternalLink, Inbox, LayoutDashboard, LifeBuoy, ListChecks, Loader2, MapPin, Monitor, Palette,
  Rocket, Tablet, Tv, Type, UserRound, type LucideIcon,
} from 'lucide-react';
import { getBackend, orgIsActive, type Backend } from '../lib/backend';
import type { FormField, Profile, Site, SiteSettings } from '../lib/types';
import Login from '../app/Login';
import { Splash } from '../app/Gate';
import { shortPath } from '../lib/shortlinks';
import { BrandMark } from '../app/Brand';
import { AccountPage, AppearancePage, BoardPage, ExportPage, FormPage, ReviewsPage, SitesPage, TextPage } from './pages';
import { OverviewPage } from './Overview';
import { GuidePage, HelpPage } from './Guide';

export interface AdminCtx {
  backend: Backend;
  profile: Profile;
  sites: Site[];
  site: Site;
  settings: SiteSettings;
  fields: FormField[];
  /** Saves part of the settings (debounced for typing). */
  patch: (p: Partial<SiteSettings>) => void;
  saveFields: (f: FormField[]) => Promise<void>;
  reloadSites: () => Promise<void>;
}

const NAV: { group: string; items: [string, string, LucideIcon][] }[] = [
  { group: 'Overview', items: [['overview', 'Dashboard', LayoutDashboard], ['setup', 'Setup guide', Rocket]] },
  { group: 'Design', items: [['form', 'Form builder', ListChecks], ['text', 'Text & wording', Type], ['appearance', 'Look & feel', Palette], ['board', 'TV board', Tv]] },
  { group: 'Responses', items: [['reviews', 'Reviews', Inbox], ['export', 'Export', Download]] },
  { group: 'Manage', items: [['sites', 'Sites & devices', Monitor], ['account', 'Account', UserRound], ['help', 'Help & guidelines', LifeBuoy]] },
];

export default function Admin() {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const refresh = useCallback(() => { getBackend().then(async (b) => { setBackend(b); setProfile(await b.me().catch(() => null)); }); }, []);
  useEffect(refresh, [refresh]);

  if (!backend || profile === undefined) return <Splash text="Loading…" />;
  if (!profile) return <Login backend={backend} title="Client dashboard" onDone={refresh} />;
  if (!orgIsActive(profile)) return <Splash big text="Subscription inactive" sub="Contact your provider to renew your plan." />;
  return <Dashboard backend={backend} profile={profile} />;
}

function Dashboard({ backend, profile }: { backend: Backend; profile: Profile }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState(() => localStorage.getItem('pt.admin.site') ?? '');
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [fields, setFields] = useState<FormField[]>([]);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const pending = useRef<Partial<SiteSettings>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reloadSites = useCallback(async () => {
    const s = await backend.listSites();
    setSites(s);
    setSiteId((cur) => (s.some((x) => x.id === cur) ? cur : s[0]?.id ?? ''));
  }, [backend]);
  useEffect(() => { reloadSites(); }, [reloadSites]);

  useEffect(() => {
    if (!siteId) return;
    localStorage.setItem('pt.admin.site', siteId);
    setSettings(null);
    Promise.all([backend.loadSettings(siteId), backend.loadFields(siteId)]).then(([s, f]) => { setSettings(s); setFields(f); });
  }, [backend, siteId]);

  const flush = useCallback(async () => {
    const p = pending.current;
    pending.current = {};
    if (!Object.keys(p).length) return;
    setSaved('saving');
    try { await backend.saveSettings(siteId, p); setSaved('saved'); } catch (e) { setSaved('error'); alert((e as Error).message); }
  }, [backend, siteId]);

  const patch = useCallback((p: Partial<SiteSettings>) => {
    setSettings((s) => (s ? { ...s, ...p } : s));
    pending.current = { ...pending.current, ...p };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 500);
  }, [flush]);

  const saveFields = useCallback(async (f: FormField[]) => {
    setSaved('saving');
    try { await backend.saveFields(siteId, f); setFields(await backend.loadFields(siteId)); setSaved('saved'); } catch (e) { setSaved('error'); throw e; }
  }, [backend, siteId]);

  const site = sites.find((s) => s.id === siteId);
  const initials = (profile.org?.name ?? profile.email ?? '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="light-app flex min-h-dvh">
      {/* sidebar */}
      <aside className="z-30 hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 flex h-dvh flex-col">
        <Link to="/admin/overview" className="flex items-center gap-3 px-5 py-5">
          <BrandMark />
          <div>
            <div className="font-hand text-[28px] font-bold leading-none text-slate-900">Paper Toss</div>
            <div className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">by Eventegration</div>
          </div>
        </Link>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6 pt-2">
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.group}</div>
              {g.items.map(([to, label, Icon]) => (
                <NavLink key={to} to={`/admin/${to}`} className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-brand/10 text-brand' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                  <Icon size={18} strokeWidth={2} />{label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">{initials}</div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-800">{profile.org?.name ?? 'Super-admin'}</div>
              <div className="truncate text-xs text-slate-500">{profile.email}</div>
            </div>
          </div>
        </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* top bar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white/90 px-4 pb-2 pt-3 backdrop-blur sm:gap-3 sm:px-6 sm:py-3">
          <Link to="/admin/overview" className="lg:hidden" title="Dashboard"><BrandMark /></Link>
          {sites.length > 0 && (
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-3 pr-1 shadow-sm sm:flex-none">
              <MapPin size={16} className="shrink-0 text-brand" />
              <span className="hidden text-xs font-medium text-slate-400 sm:inline">Site</span>
              <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className="min-w-0 flex-1 cursor-pointer truncate bg-transparent py-1 pr-2 text-sm font-semibold text-slate-800 outline-none">
                {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          )}
          <span className="hidden md:inline"><SaveState s={saved} /></span>
          <div className="flex items-center gap-2 sm:ml-auto">
            {site && (
              <>
                <a href={shortPath('kiosk', site)} target="_blank" rel="noreferrer" title="Open tablet" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 sm:px-3"><Tablet size={16} /><span className="hidden sm:inline">Open tablet</span><ExternalLink size={13} className="hidden text-slate-400 sm:block" /></a>
                <a href={shortPath('board', site)} target="_blank" rel="noreferrer" title="Open TV" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 sm:px-3"><Tv size={16} /><span className="hidden sm:inline">Open TV</span><ExternalLink size={13} className="hidden text-slate-400 sm:block" /></a>
              </>
            )}
          </div>
          <nav className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 pb-1 pt-1 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:hidden">
            {NAV.flatMap((g) => g.items).map(([to, label, Icon]) => (
              <NavLink key={to} to={`/admin/${to}`} ref={(el) => { if (el?.getAttribute('aria-current') === 'page') el.scrollIntoView({ block: 'nearest', inline: 'center' }); }} className={({ isActive }) => `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium ${isActive ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600'}`}><Icon size={14} />{label}</NavLink>
            ))}
          </nav>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          {!site ? (
            sites.length === 0 ? <SitesPage ctx={{ backend, profile, sites, reloadSites }} /> : <div className="text-slate-400">Loading…</div>
          ) : !settings ? <div className="flex items-center gap-2 text-slate-400"><Loader2 size={16} className="animate-spin" />Loading…</div> : (() => {
            const ctx: AdminCtx = { backend, profile, sites, site, settings, fields, patch, saveFields, reloadSites };
            return (
              <Routes>
                <Route index element={<Navigate to="overview" replace />} />
                <Route path="overview" element={<OverviewPage ctx={ctx} />} />
                <Route path="setup" element={<GuidePage ctx={ctx} />} />
                <Route path="appearance" element={<AppearancePage ctx={ctx} />} />
                <Route path="form" element={<FormPage ctx={ctx} />} />
                <Route path="text" element={<TextPage ctx={ctx} />} />
                <Route path="board" element={<BoardPage ctx={ctx} />} />
                <Route path="reviews" element={<ReviewsPage ctx={ctx} />} />
                <Route path="export" element={<ExportPage ctx={ctx} />} />
                <Route path="sites" element={<SitesPage ctx={ctx} />} />
                <Route path="account" element={<AccountPage ctx={ctx} />} />
                <Route path="help" element={<HelpPage />} />
                <Route path="*" element={<Navigate to="/admin/overview" replace />} />
              </Routes>
            );
          })()}
        </main>
      </div>
    </div>
  );
}

function SaveState({ s }: { s: 'idle' | 'saving' | 'saved' | 'error' }) {
  if (s === 'idle') return <span className="text-xs text-slate-400">Changes save automatically</span>;
  if (s === 'saving') return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500"><Loader2 size={14} className="animate-spin" />Saving…</span>;
  if (s === 'saved') return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600"><Check size={14} strokeWidth={3} />All changes saved</span>;
  return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600"><CloudOff size={14} />Save failed</span>;
}
