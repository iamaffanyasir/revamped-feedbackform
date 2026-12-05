import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { getBackend, orgIsActive, type Backend } from '../lib/backend';
import type { FormField, Profile, Site, SiteSettings } from '../lib/types';
import Login from '../app/Login';
import { Splash } from '../app/Gate';
import { AccountPage, AppearancePage, BoardPage, ExportPage, FormPage, ReviewsPage, SitesPage, TextPage } from './pages';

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

const NAV = [
  ['appearance', 'Appearance'],
  ['form', 'Form builder'],
  ['text', 'Text'],
  ['board', 'Board'],
  ['reviews', 'Reviews'],
  ['export', 'Export'],
  ['sites', 'Sites & devices'],
  ['account', 'Account'],
] as const;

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

  return (
    <div className="min-h-dvh bg-[#0b0b0f] text-white">
      <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-white/10 bg-[#0b0b0f]/90 px-6 py-3 backdrop-blur">
        <Link to="/" className="font-hand text-3xl font-bold">Paper Toss</Link>
        <span className="text-sm text-white/40">{profile.org?.name ?? 'Super-admin'}</span>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-white/40">{saved === 'saving' ? 'Saving…' : saved === 'saved' ? 'Saved ✓' : saved === 'error' ? 'Save failed' : ''}</span>
          {sites.length > 0 && (
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className="rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-sm">
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          {profile.role === 'superadmin' && <Link to="/super" className="text-sm text-white/60 hover:text-white">Super-admin →</Link>}
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl gap-8 px-6 py-8">
        <nav className="sticky top-20 hidden h-fit w-48 shrink-0 space-y-1 md:block">
          {NAV.map(([to, label]) => (
            <NavLink key={to} to={`/admin/${to}`} className={({ isActive }) => `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white'}`}>{label}</NavLink>
          ))}
        </nav>
        <main className="min-w-0 flex-1">
          <nav className="mb-6 flex gap-2 overflow-x-auto md:hidden">
            {NAV.map(([to, label]) => <NavLink key={to} to={`/admin/${to}`} className={({ isActive }) => `shrink-0 rounded-full px-3 py-1.5 text-sm ${isActive ? 'bg-white text-black' : 'bg-white/10'}`}>{label}</NavLink>)}
          </nav>
          {!site ? (
            sites.length === 0 ? <SitesPage ctx={{ backend, profile, sites, reloadSites }} /> : <div className="text-white/50">Loading…</div>
          ) : !settings ? <div className="text-white/50">Loading…</div> : (() => {
            const ctx: AdminCtx = { backend, profile, sites, site, settings, fields, patch, saveFields, reloadSites };
            return (
              <Routes>
                <Route index element={<Navigate to="appearance" replace />} />
                <Route path="appearance" element={<AppearancePage ctx={ctx} />} />
                <Route path="form" element={<FormPage ctx={ctx} />} />
                <Route path="text" element={<TextPage ctx={ctx} />} />
                <Route path="board" element={<BoardPage ctx={ctx} />} />
                <Route path="reviews" element={<ReviewsPage ctx={ctx} />} />
                <Route path="export" element={<ExportPage ctx={ctx} />} />
                <Route path="sites" element={<SitesPage ctx={ctx} />} />
                <Route path="account" element={<AccountPage ctx={ctx} />} />
                <Route path="*" element={<Navigate to="/admin/appearance" replace />} />
              </Routes>
            );
          })()}
        </main>
      </div>
    </div>
  );
}
