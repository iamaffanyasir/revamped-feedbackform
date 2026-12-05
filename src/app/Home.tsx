import { Link } from 'react-router-dom';

const apps = [
  { to: '/kiosk', title: 'Kiosk', sub: 'Tablet, full screen: write, crumple, flick', emoji: '📝' },
  { to: '/board', title: 'Board', sub: 'TV, full screen: catch, unfold, pin', emoji: '📺' },
  { to: '/admin', title: 'Dashboard', sub: 'Wallpapers, colours, fields, reviews, export', emoji: '🎛️' },
  { to: '/super', title: 'Super-admin', sub: 'Client logins, plans, limits', emoji: '🔑' },
];

export default function Home() {
  const demo = !import.meta.env.VITE_SUPABASE_URL;
  return (
    <div className="min-h-dvh bg-[#0b0b0f] px-6 py-16 text-white">
      <div className="mx-auto max-w-3xl">
        <div className="font-hand text-6xl font-bold">Paper Toss</div>
        <p className="mt-2 text-white/60">Feedback guests can write, crumple and throw.</p>
        {demo && (
          <div className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">
            <b>Demo mode.</b> No Supabase keys are set, so everything is stored in this browser. Open <b>Kiosk</b> and <b>Board</b> in two windows side by side and throw a review across.
            Sign in with <b>owner@demo.test</b> / <b>demo</b> (super-admin: <b>admin@demo.test</b> / <b>demo</b>).
          </div>
        )}
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {apps.map((a) => (
            <Link key={a.to} to={a.to} className="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/30 hover:bg-white/10">
              <div className="text-3xl">{a.emoji}</div>
              <div className="mt-3 text-xl font-semibold">{a.title}</div>
              <div className="mt-1 text-sm text-white/50">{a.sub}</div>
              <div className="mt-3 font-mono text-xs text-white/30">{a.to}</div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
