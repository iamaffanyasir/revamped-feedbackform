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
    <div className="grid h-dvh place-items-center bg-black p-8 text-center text-white">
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

  return (
    <div className="grid min-h-dvh place-items-center bg-[#0b0b0f] p-6 text-white">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-white/5 p-8">
        <div className="font-hand text-4xl font-bold">{role === 'kiosk' ? 'This tablet is the kiosk' : 'This screen is the board'}</div>
        <p className="text-sm text-white/60">Pick the site it belongs to. A site is one tablet + TV pair.</p>
        {!sites ? <div className="text-white/50">Loading sites…</div> : sites.length === 0 ? <div className="text-white/60">No sites yet. Create one in the dashboard first.</div> : (
          <div className="space-y-2">
            {sites.map((s) => (
              <label key={s.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 ${site === s.id ? 'border-white/60 bg-white/10' : 'border-white/10'}`}>
                <input type="radio" name="site" checked={site === s.id} onChange={() => setSite(s.id)} />
                {s.name}
              </label>
            ))}
          </div>
        )}
        <label className="block text-sm text-white/60">Device name
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white outline-none" />
        </label>
        {err && <div className="text-sm text-red-400">{err}</div>}
        <button disabled={!site || busy} onClick={go} className="w-full rounded-lg bg-white py-2.5 font-semibold text-black disabled:opacity-40">{busy ? 'Saving…' : 'Start'}</button>
      </div>
    </div>
  );
}
