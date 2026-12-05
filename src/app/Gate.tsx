import { CircleCheck, Loader2, MapPin, Play, Tablet, Tv } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { getBackend, orgIsActive, type Backend } from '../lib/backend';
import { loadDevice, saveDevice, type DeviceConfig } from '../lib/device';
import type { DeviceRole, Profile, Site } from '../lib/types';
import Login from './Login';

export interface GateCtx { backend: Backend; profile: Profile; device: DeviceConfig; preview: boolean; recheck: () => void }

/**
 * Everything a kiosk or board needs before its scene: sign-in, an active subscription,
 * and a site + device registration (first run only).
 */
export default function Gate({ role, children }: { role: DeviceRole; children: (ctx: GateCtx) => ReactNode }) {
  const params = new URLSearchParams(location.search);
  const preview = params.get('preview') === '1';
  const previewSite = params.get('site');
  const [backend, setBackend] = useState<Backend | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [device, setDevice] = useState<DeviceConfig | null>(() => (preview && previewSite ? { siteId: previewSite, siteName: '', deviceId: null, role } : loadDevice(role)));
  const [error, setError] = useState('');

  const recheck = useCallback(() => {
    getBackend().then(async (b) => {
      setBackend(b);
      try { setProfile(await b.me()); setError(''); } catch (e) {
        // Offline at boot: keep the last known profile so a cached kiosk still runs.
        setError((e as Error).message);
        setProfile((p) => p ?? null);
      }
    });
  }, []);

  useEffect(() => {
    recheck();
    const t = setInterval(recheck, 5 * 60_000); // subscription status
    return () => clearInterval(t);
  }, [recheck]);

  if (!backend || profile === undefined) return <Splash text="Starting…" />;
  if (!profile) return error ? <Splash text={`Can't reach the server: ${error}`} /> : <Login backend={backend} title={role === 'kiosk' ? 'Set up this tablet' : 'Set up this TV'} onDone={recheck} />;
  if (!orgIsActive(profile)) return <Splash big text="Subscription inactive" sub="Please contact your provider to renew." />;
  if (!device) return <SitePicker backend={backend} role={role} onDone={setDevice} />;
  return <>{children({ backend, profile, device, preview, recheck })}</>;
}

export function Splash({ text, sub, big }: { text: string; sub?: string; big?: boolean }) {
  return (
    <div className="grid h-dvh place-items-center bg-[#0b0b0f] p-8 text-center text-white">
      <div>
        <div className={big ? 'font-hand text-6xl font-bold' : 'text-white/50'}>{text}</div>
        {sub && <div className="mt-3 text-white/50">{sub}</div>}
      </div>
    </div>
  );
}

function SitePicker({ backend, role, onDone }: { backend: Backend; role: DeviceRole; onDone: (d: DeviceConfig) => void }) {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [site, setSite] = useState('');
  const [name, setName] = useState(role === 'kiosk' ? 'Tablet' : 'TV');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    backend.listSites().then((s) => { setSites(s); if (s[0]) setSite(s[0].id); }).catch((e) => setErr(e.message));
  }, [backend]);

  const go = async () => {
    setBusy(true);
    try {
      const deviceId = await backend.registerDevice(site, role, name);
      const d: DeviceConfig = { siteId: site, siteName: sites?.find((s) => s.id === site)?.name ?? '', deviceId, role };
      saveDevice(d);
      onDone(d);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const Icon = role === 'kiosk' ? Tablet : Tv;
  return (
    <div className="light-app grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-md space-y-5 rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/5">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand/10 text-brand"><Icon size={28} /></div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Device setup</div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{role === 'kiosk' ? 'Use this as the tablet' : 'Use this as the TV'}</h1>
          </div>
        </div>
        <p className="text-sm text-slate-500">Pick the site this {role === 'kiosk' ? 'tablet' : 'screen'} belongs to. A site is one event space with its own tablet and TV.</p>
        {!sites ? <div className="flex items-center gap-2 text-sm text-slate-400"><Loader2 size={16} className="animate-spin" />Loading sites…</div> : sites.length === 0 ? <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No sites yet. Create one in the dashboard first.</div> : (
          <div className="space-y-2">
            {sites.map((s) => (
              <label key={s.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition ${site === s.id ? 'border-brand bg-brand/5 ring-4 ring-brand/10' : 'border-slate-200 hover:bg-slate-50'}`}>
                <input type="radio" name="site" className="sr-only" checked={site === s.id} onChange={() => setSite(s.id)} />
                <MapPin size={18} className={site === s.id ? 'text-brand' : 'text-slate-400'} />
                <span className="flex-1 font-medium text-slate-800">{s.name}</span>
                {site === s.id && <CircleCheck size={20} className="text-brand" />}
              </label>
            ))}
          </div>
        )}
        <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Device name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={role === 'kiosk' ? 'e.g. Entrance tablet' : 'e.g. Main hall TV'} className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-slate-900 shadow-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
          <span className="mt-1 block text-xs text-slate-400">Helps you recognise it under Sites &amp; devices.</span>
        </label>
        {err && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{err}</div>}
        <button disabled={!site || busy} onClick={go} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 font-semibold text-white shadow-md shadow-brand/30 hover:bg-brand-dark disabled:opacity-40">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}{busy ? 'Saving…' : 'Start'}
        </button>
      </div>
    </div>
  );
}
