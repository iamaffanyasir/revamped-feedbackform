import { useState } from 'react';
import { Info, Loader2, Lock, LogIn, Mail } from 'lucide-react';
import type { Backend } from '../lib/backend';
import { BrandLockup } from './Brand';

const field = 'w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3.5 text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10';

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
    <div className="light-app grid min-h-dvh place-items-center p-6">
      <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/5">
        <BrandLockup size={44} />
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in with the email and password from Eventegration.</p>
        </div>
        {backend.mode === 'demo' && (
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
            <Info size={15} className="mt-px shrink-0 text-amber-600" />
            <span>Demo mode. Use <b>owner@demo.test</b> / <b>demo</b></span>
          </div>
        )}
        <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Email</span>
          <div className="relative"><Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={field} type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        </label>
        <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
          <div className="relative"><Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={field} type="password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        </label>
        {err && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{err}</div>}
        <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 font-semibold text-white shadow-md shadow-brand/30 transition hover:bg-brand-dark disabled:opacity-50">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />}{busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
