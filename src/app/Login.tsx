import { useState } from 'react';
import type { Backend } from '../lib/backend';

export default function Login({ backend, title, onDone }: { backend: Backend; title: string; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try { await backend.signIn(email, password); onDone(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-[#0b0b0f] p-6 text-white">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-white/5 p-8 shadow-2xl">
        <div>
          <div className="font-hand text-4xl font-bold">Paper Toss</div>
          <div className="mt-1 text-sm text-white/50">{title}</div>
        </div>
        {backend.mode === 'demo' && (
          <div className="rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            Demo mode (no Supabase keys). Client: <b>owner@demo.test</b> / <b>demo</b> · Super-admin: <b>admin@demo.test</b> / <b>demo</b>
          </div>
        )}
        <input className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 outline-none focus:border-white/30" type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 outline-none focus:border-white/30" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <div className="text-sm text-red-400">{err}</div>}
        <button disabled={busy} className="w-full rounded-lg bg-white py-2.5 font-semibold text-black disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
