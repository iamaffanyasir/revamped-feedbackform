import { Delete, LogOut, MapPin, Minimize2, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Backend } from '../lib/backend';
import { clearDevice, queueLength, type DeviceConfig } from '../lib/device';

/** Hidden staff menu: five quick taps in the top-left corner, then the PIN. */
export default function ExitMenu({ backend, device, pin, extra }: { backend: Backend; device: DeviceConfig; pin: string; extra?: string }) {
  const taps = useRef<number[]>([]);
  const [stage, setStage] = useState<'closed' | 'pin' | 'menu'>('closed');
  const [entry, setEntry] = useState('');
  const [shake, setShake] = useState(false);

  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now];
    if (taps.current.length >= 5) { taps.current = []; setEntry(''); setStage('pin'); }
  };

  const press = (d: string) => {
    const next = (entry + d).slice(0, 8);
    setEntry(next);
    if (next.length >= pin.length) {
      if (next === pin) setStage('menu');
      else { setShake(true); setTimeout(() => { setShake(false); setEntry(''); }, 400); }
    }
  };

  const signOut = async () => { await backend.signOut(); clearDevice(device.role); location.reload(); };
  const changeSite = () => { clearDevice(device.role); location.reload(); };

  return (
    <>
      <div onPointerDown={tap} className="absolute left-0 top-0 z-40 h-24 w-24" />
      {stage !== 'closed' && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm" onPointerDown={(e) => e.target === e.currentTarget && setStage('closed')}>
          {stage === 'pin' ? (
            <div className={`w-72 rounded-2xl bg-neutral-900 p-6 text-white shadow-2xl ${shake ? 'animate-pulse' : ''}`}>
              <div className="mb-4 text-center text-sm text-white/60">Staff PIN</div>
              <div className="mb-5 flex justify-center gap-2">
                {Array.from({ length: pin.length }).map((_, i) => <span key={i} className={`h-3 w-3 rounded-full ${i < entry.length ? 'bg-white' : 'bg-white/20'}`} />)}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k) => k === '' ? <span key="blank" /> : (
                  <button key={k} onClick={() => (k === 'del' ? setEntry(entry.slice(0, -1)) : press(k))} className="h-14 rounded-xl bg-white/10 text-xl active:bg-white/25">{k === 'del' ? <Delete className="mx-auto" size={22} /> : k}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="w-80 space-y-3 rounded-2xl bg-neutral-900 p-6 text-white shadow-2xl">
              <div className="text-lg font-semibold">{device.siteName || 'This device'}</div>
              <div className="text-xs text-white/50">{device.role} · {backend.mode} mode{extra ? ` · ${extra}` : ''} · {queueLength()} queued</div>
              <button onClick={() => location.reload()} className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 py-3"><RefreshCw size={16} />Reload</button>
              <button onClick={() => document.exitFullscreen?.().catch(() => {})} className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 py-3"><Minimize2 size={16} />Leave full screen</button>
              <button onClick={changeSite} className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 py-3"><MapPin size={16} />Change site</button>
              <button onClick={signOut} className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-500/20 py-3 text-red-300"><LogOut size={16} />Sign out this device</button>
              <button onClick={() => setStage('closed')} className="w-full py-2 text-sm text-white/50">Close</button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
