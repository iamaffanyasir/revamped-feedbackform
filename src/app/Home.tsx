import { Link } from 'react-router-dom';
import { ArrowRight, Info, LayoutDashboard, ShieldCheck, Tablet, Tv, type LucideIcon } from 'lucide-react';
import { BrandLockup } from './Brand';

const apps: { to: string; title: string; sub: string; icon: LucideIcon; tag: string }[] = [
  { to: '/kiosk', title: 'Tablet', sub: 'Guests write, crumple and flick their review.', icon: Tablet, tag: 'Open on the tablet' },
  { to: '/board', title: 'TV board', sub: 'Reviews land, unfold and pin to the wall.', icon: Tv, tag: 'Open on the TV' },
  { to: '/admin', title: 'Dashboard', sub: 'Set up your form, look, devices and see insights.', icon: LayoutDashboard, tag: 'For organisers' },
  { to: '/super', title: 'Super-admin', sub: 'Client logins, plans and limits.', icon: ShieldCheck, tag: 'Eventegration only' },
];

export default function Home() {
  const demo = !import.meta.env.VITE_SUPABASE_URL;
  return (
    <div className="light-app min-h-dvh px-6 py-16">
      <div className="mx-auto max-w-4xl">
        <BrandLockup size={52} />
        <h1 className="mt-10 max-w-2xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">Feedback your guests can <span className="text-brand">write, crumple and throw.</span></h1>
        <p className="mt-4 max-w-xl text-lg text-slate-500">A tablet for writing, a TV for the wall, and a dashboard to run it all.</p>
        {demo && (
          <div className="mt-8 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <Info size={18} className="mt-0.5 shrink-0 text-amber-600" />
            <div><b>Demo mode.</b> Everything is stored in this browser. Open the Tablet and TV board in two windows side by side and throw a review across. Sign in with <b>owner@demo.test</b> / <b>demo</b>.</div>
          </div>
        )}
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {apps.map((a) => (
            <Link key={a.to} to={a.to} className="group rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-lg">
              <div className="flex items-center justify-between">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand/10 text-brand"><a.icon size={24} /></div>
                <span className="text-xs font-medium text-slate-400">{a.tag}</span>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xl font-semibold text-slate-900">{a.title}<ArrowRight size={18} className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-brand" /></div>
              <div className="mt-1 text-sm text-slate-500">{a.sub}</div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
