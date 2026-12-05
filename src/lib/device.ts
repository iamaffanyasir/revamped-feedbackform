import type { Backend } from './backend';
import type { Answers, DeviceRole } from './types';

export interface DeviceConfig { siteId: string; siteName: string; deviceId: string | null; role: DeviceRole }

const key = (role: DeviceRole) => `pt.device.${role}`;

export const loadDevice = (role: DeviceRole): DeviceConfig | null => {
  try { return JSON.parse(localStorage.getItem(key(role)) ?? 'null'); } catch { return null; }
};
export const saveDevice = (c: DeviceConfig) => localStorage.setItem(key(c.role), JSON.stringify(c));
export const clearDevice = (role: DeviceRole) => localStorage.removeItem(key(role));

// ---- Offline queue: a review sent while the network is down is kept and uploaded later ----

interface Pending { localId: string; siteId: string; deviceId: string | null; answers: Answers; color: string; thrown: boolean }
const QKEY = 'pt.queue';
const readQ = (): Pending[] => { try { return JSON.parse(localStorage.getItem(QKEY) ?? '[]'); } catch { return []; } };
const writeQ = (q: Pending[]) => localStorage.setItem(QKEY, JSON.stringify(q));

/** Saves the review now if possible; otherwise queues it. Returns a handle for throwReview. */
export async function submitOrQueue(b: Backend, siteId: string, deviceId: string | null, answers: Answers, color: string): Promise<{ id?: string; localId?: string }> {
  try {
    return { id: await b.submitReview(siteId, deviceId, answers, color) };
  } catch (e) {
    console.warn('submit failed, queued', e);
    const localId = `local-${Date.now()}`;
    writeQ([...readQ(), { localId, siteId, deviceId, answers, color, thrown: false }]);
    return { localId };
  }
}

export async function throwOrQueue(b: Backend, h: { id?: string; localId?: string }) {
  if (h.localId) { writeQ(readQ().map((p) => (p.localId === h.localId ? { ...p, thrown: true } : p))); return; }
  if (!h.id) return;
  try { await b.throwReview(h.id); } catch (e) {
    console.warn('throw failed, will retry', e);
    setTimeout(() => throwOrQueue(b, h), 5000);
  }
}

let flushing = false;
export async function flushQueue(b: Backend) {
  if (flushing) return;
  flushing = true;
  try {
    for (const p of readQ()) {
      try {
        const id = await b.submitReview(p.siteId, p.deviceId, p.answers, p.color);
        if (p.thrown) await b.throwReview(id);
        writeQ(readQ().filter((x) => x.localId !== p.localId));
      } catch { break; /* still offline or rate-limited; try again later */ }
    }
  } finally { flushing = false; }
}
export const queueLength = () => readQ().length;

// ---- Screen Wake Lock: keep the display on, re-request when the page becomes visible ----

export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  const req = async () => {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* not allowed yet */ }
  };
  const onVis = () => { if (document.visibilityState === 'visible') req(); };
  req();
  document.addEventListener('visibilitychange', onVis);
  return () => { document.removeEventListener('visibilitychange', onVis); lock?.release().catch(() => {}); };
}

export function goFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
