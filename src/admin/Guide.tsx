import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BatteryCharging, Check, CircleCheck, Copy, EyeOff, Hand, KeyRound, LifeBuoy, ListChecks, Lock, MapPin, Palette,
  PenLine, Rocket, Send, ShieldCheck, Sparkles, Sun, Tablet, Tv, Type, Wifi, WifiOff, type LucideIcon,
} from 'lucide-react';
import type { AdminCtx } from './Admin';
import type { Device, Review } from '../lib/types';
import { defaultSettings } from '../lib/defaults';
import { shortUrl, typedUrl } from '../lib/shortlinks';
import { Btn, Callout, PageHeader, Section } from './ui';

export interface SetupStep {
  id: string; icon: LucideIcon; title: string; summary: string; how: string[]; to: string; action: string; auto: boolean; done: boolean; url?: string;
}

/** The setup checklist. Steps tick themselves when the app can tell they are done; the rest can be ticked by hand. */
export function useSetupSteps(ctx: AdminCtx, devices: Device[], reviews: Review[]) {
  const key = `pt.guide.${ctx.site.id}`;
  const [manual, setManual] = useState<Record<string, boolean>>(() => JSON.parse(localStorage.getItem(key) ?? '{}'));
  useEffect(() => { setManual(JSON.parse(localStorage.getItem(key) ?? '{}')); }, [key]);
  const mark = useCallback((id: string, v: boolean) => {
    setManual((m) => { const n = { ...m, [id]: v }; localStorage.setItem(key, JSON.stringify(n)); return n; });
  }, [key]);

  const s = ctx.settings, d = defaultSettings(s.site_id);
  const steps = useMemo<SetupStep[]>(() => {
    const raw: Omit<SetupStep, 'done'>[] = [
      { id: 'form', icon: ListChecks, title: 'Choose your questions', summary: 'Decide what guests write on the paper.', to: '/admin/form', action: 'Open form builder',
        how: ['Keep it short: 3–4 questions work best on a tablet.', 'Name, a star rating and one written answer is a great start.', 'Add a multiple-choice question to learn what people liked most.', 'Press Save form when you are done.'],
        auto: ctx.fields.some((f) => !['name', 'rating', 'review', 'phone'].includes(f.key)) },
      { id: 'text', icon: Type, title: 'Write your wording', summary: 'Heading on the paper, title on the TV and the thank-you message.', to: '/admin/text', action: 'Edit wording',
        how: ['Use a friendly heading, for example "How was the event?".', 'The TV title sits above the wall of reviews.', 'Everything saves as you type.'],
        auto: s.heading !== d.heading || s.board_title !== d.board_title },
      { id: 'look', icon: Palette, title: 'Pick the look', summary: 'Wallpapers for the tablet and TV, and the paper colour.', to: '/admin/appearance', action: 'Open look & feel',
        how: ['Upload your event artwork as the tablet and TV wallpaper.', 'Choose one paper colour, or a random pastel for each guest.', 'Check the live preview on the same page.'],
        auto: !!(s.tablet_wallpaper_url || s.board_wallpaper_url) },
      { id: 'pin', icon: KeyRound, title: 'Set the TV board and staff PIN', summary: 'How many reviews show, the layout, and a PIN only staff know.', to: '/admin/board', action: 'Open TV board settings',
        how: ['Choose how many reviews stay on the wall (6–20).', 'Turn on "Approve first" if you want to check reviews before they show.', 'Change the staff PIN from 1234 to your own number.'],
        auto: s.exit_pin !== d.exit_pin },
      { id: 'tablet', icon: Tablet, title: 'Connect the tablet', summary: 'This is where guests write their review.', to: '/admin/sites', action: 'See devices', url: shortUrl('kiosk', ctx.site),
        how: ['On the tablet, open Chrome or Safari and type the short link below.', 'Sign in with your dashboard email and password (only the first time).', 'It connects to this site by itself. Tap once to go full screen.', 'Tip: use the browser menu, then Add to Home screen, so it opens like an app.'],
        auto: devices.some((x) => x.role === 'kiosk') },
      { id: 'tv', icon: Tv, title: 'Connect the TV', summary: 'The big screen where reviews land and pin to the wall.', to: '/admin/sites', action: 'See devices', url: shortUrl('board', ctx.site),
        how: ['On the TV, a laptop plugged into it, or a TV stick, open the browser and type the short link below.', 'Sign in once. The TV remembers it and connects to this site by itself.', 'Click once anywhere to go full screen.', 'A green dot in the top-right corner means it is live.'],
        auto: devices.some((x) => x.role === 'board') },
      { id: 'test', icon: Send, title: 'Do a test throw', summary: 'Write a review on the tablet and flick it to the TV.', to: '/admin/reviews', action: 'See reviews',
        how: ['Fill in the paper and press Send. It crumples into a ball.', 'Flick the ball upwards with your finger.', 'Watch it land on the TV, unfold and pin to the wall.', 'You can hide or delete test reviews under Reviews.'],
        auto: reviews.length > 0 },
    ];
    return raw.map((r) => ({ ...r, done: r.auto || !!manual[r.id] }));
  }, [ctx.fields, ctx.site, s, d, devices, reviews, manual]);

  return { steps, done: steps.filter((x) => x.done).length, mark };
}

export function GuidePage({ ctx }: { ctx: AdminCtx }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  useEffect(() => {
    ctx.backend.listDevices(ctx.site.id).then(setDevices);
    ctx.backend.listReviews(ctx.site.id, { status: 'all', limit: 1 }).then(setReviews);
  }, [ctx.backend, ctx.site.id]);
  const { steps, done, mark } = useSetupSteps(ctx, devices, reviews);
  const next = steps.find((x) => !x.done);
  const [open, setOpen] = useState<string | null>(null);
  const current = open ?? next?.id ?? null;

  return (
    <div className="space-y-6">
      <PageHeader icon={Rocket} title="Setup guide" desc="Seven short steps from a blank account to reviews flying across the room. Most people finish in about 10 minutes." />

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-slate-500">Your progress</div>
            <div className="text-2xl font-bold text-slate-900">{done === steps.length ? 'All set — you are ready for guests!' : `${done} of ${steps.length} steps done`}</div>
          </div>
          {done === steps.length && <Sparkles className="text-accent" size={32} />}
        </div>
        <div className="mt-4 flex gap-1.5">
          {steps.map((x) => <div key={x.id} className={`h-2 flex-1 rounded-full ${x.done ? 'bg-emerald-500' : 'bg-slate-200'}`} />)}
        </div>
      </div>

      <div className="space-y-3">
        {steps.map((x, i) => {
          const isOpen = current === x.id;
          return (
            <div key={x.id} className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${isOpen ? 'border-brand/40 ring-4 ring-brand/5' : 'border-slate-200/80'}`}>
              <button type="button" onClick={() => setOpen(isOpen ? '' : x.id)} className="flex w-full items-center gap-4 px-5 py-4 text-left">
                <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${x.done ? 'bg-emerald-500 text-white' : isOpen ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500'}`}>
                  {x.done ? <Check size={18} strokeWidth={3} /> : i + 1}
                </div>
                <x.icon size={20} className={x.done ? 'text-emerald-600' : 'text-brand'} />
                <div className="min-w-0 flex-1">
                  <div className={`font-semibold ${x.done ? 'text-slate-500' : 'text-slate-900'}`}>{x.title}</div>
                  <div className="truncate text-sm text-slate-500">{x.summary}</div>
                </div>
                {x.done && <span className="hidden text-xs font-semibold text-emerald-600 sm:block">Done</span>}
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-5 sm:pl-[88px]">
                  <ol className="space-y-2.5">
                    {x.how.map((h, j) => (
                      <li key={j} className="flex gap-3 text-sm text-slate-700">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">{j + 1}</span>{h}
                      </li>
                    ))}
                  </ol>
                  {x.url && <CopyUrl url={x.url} />}
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link to={x.to} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-brand/30 hover:bg-brand-dark">{x.action}<ArrowRight size={16} /></Link>
                    {!x.auto && <Btn icon={x.done ? undefined : CircleCheck} onClick={() => mark(x.id, !x.done)}>{x.done ? 'Mark as not done' : 'Mark as done'}</Btn>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Callout tone="tip" title="Need a hand?">Read <Link to="/admin/help" className="font-semibold underline">Help &amp; guidelines</Link> for tips on running the day, the staff menu and fixing common problems.</Callout>
    </div>
  );
}

function CopyUrl({ url }: { url: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="mt-4 flex max-w-lg items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pl-3.5 shadow-sm">
      <MapPin size={15} className="shrink-0 text-slate-400" />
      <code className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800" title={url}>{typedUrl(url)}</code>
      <Btn small icon={ok ? Check : Copy} onClick={() => { navigator.clipboard?.writeText(url); setOk(true); setTimeout(() => setOk(false), 1500); }}>{ok ? 'Copied' : 'Copy'}</Btn>
    </div>
  );
}

// ---------------------------------------------------------------- Help & guidelines
const FLOW: [LucideIcon, string, string][] = [
  [PenLine, 'Write', 'The guest fills in the paper on the tablet: name, stars and a few words.'],
  [Hand, 'Crumple', 'They press Send and the paper scrunches into a ball in their hands.'],
  [Send, 'Toss', 'They flick the ball upwards. It flies off the top of the tablet.'],
  [Tv, 'Pin', 'It lands on the TV, unfolds and pins to the wall. The oldest one crumples away.'],
];

const TIPS: [LucideIcon, string, string][] = [
  [BatteryCharging, 'Keep the tablet charging', 'A 3D scene uses more battery than a normal page. Plug the tablet in for the whole event.'],
  [Lock, 'Lock the tablet to the app', 'Use Guided Access (iPad) or Screen pinning (Android) so guests cannot leave the page.'],
  [Sun, 'Turn off auto-lock and sleep', 'Set the tablet and TV to never sleep while the event is running.'],
  [Wifi, 'Use stable Wi-Fi', 'Both screens need internet. If the tablet drops offline, reviews are kept and sent when it reconnects.'],
  [Sparkles, 'Invite people to try it', 'Place the tablet near the TV so guests see their review land. It is the best advert for the next person.'],
  [ShieldCheck, 'Contact details stay private', 'Phone and email answers are never shown on the TV. They only appear in Reviews and in exports.'],
];

const FAQ: [string, string][] = [
  ['The TV is not receiving reviews', 'Check the dot in the top-right corner of the TV. Green means live, amber means it is checking every few seconds, red means offline. Make sure the tablet and TV are on the same site.'],
  ['How do I leave the full-screen app on the tablet or TV?', 'Tap the top-left corner five times quickly, then enter your staff PIN. The staff menu lets you reload, leave full screen, change site or sign the device out.'],
  ['A guest wrote something inappropriate', 'Open Reviews and press Hide. It is taken off the TV straight away. To check every review first, turn on "Approve first" under TV board.'],
  ['Can I use more than one tablet or TV?', 'Yes. Each site is one event space. Add more sites under Sites & devices (your plan sets how many).'],
  ['The animation looks slow on an older device', 'Under Look & feel, set 3D quality to Low. It uses simpler paper and no shadows.'],
  ['How do I get the reviews into Excel?', 'Open Export, choose the dates and press Excel (.xlsx) or CSV. Every question becomes a column.'],
];

export function HelpPage() {
  return (
    <div className="space-y-6">
      <PageHeader icon={LifeBuoy} title="Help & guidelines" desc="How Paper Toss works for your guests, how to run it on the day, and answers to common questions." />

      <Section title="What your guests do" desc="Four steps, no instructions needed. The tablet shows hints along the way.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {FLOW.map(([Icon, t, d], i) => (
            <div key={t} className="relative rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white shadow-sm shadow-brand/30"><Icon size={20} /></div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Step {i + 1}</span>
              </div>
              <div className="mt-3 text-lg font-semibold text-slate-900">{t}</div>
              <p className="mt-1 text-sm text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Running the day" desc="Good habits that keep everything smooth.">
        <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
          {TIPS.map(([Icon, t, d]) => (
            <div key={t} className="flex gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Icon size={18} /></div>
              <div><div className="font-semibold text-slate-800">{t}</div><p className="mt-0.5 text-sm text-slate-600">{d}</p></div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="The staff menu" desc="Hidden from guests, always one gesture away for your team.">
        <div className="grid gap-4 md:grid-cols-3">
          {([[Hand, 'Tap five times', 'Tap the top-left corner of the tablet or TV five times in a row.'], [KeyRound, 'Enter the PIN', 'Type the staff PIN you set under TV board.'], [ListChecks, 'Choose an action', 'Reload, leave full screen, change site or sign out this device.']] as [LucideIcon, string, string][]).map(([Icon, t, d], i) => (
            <div key={t} className="flex gap-3 rounded-2xl border border-slate-200 p-4">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-900 text-sm font-bold text-white">{i + 1}</div>
              <div><div className="flex items-center gap-2 font-semibold text-slate-800"><Icon size={16} className="text-brand" />{t}</div><p className="mt-0.5 text-sm text-slate-600">{d}</p></div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Connection light on the TV" desc="A small dot in the top-right corner of the board shows the connection.">
        <div className="grid gap-3 sm:grid-cols-3">
          {([['bg-emerald-500', Wifi, 'Green — live', 'Reviews arrive the instant they are thrown.'], ['bg-amber-400', EyeOff, 'Amber — checking', 'Live updates are blocked, so it checks every few seconds.'], ['bg-red-500', WifiOff, 'Red — offline', 'No internet. Reviews appear once it reconnects.']] as [string, LucideIcon, string, string][]).map(([c, Icon, t, d]) => (
            <div key={t} className="flex gap-3 rounded-2xl border border-slate-200 p-4">
              <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${c}`} />
              <div><div className="flex items-center gap-2 font-semibold text-slate-800">{t}<Icon size={14} className="text-slate-400" /></div><p className="mt-0.5 text-sm text-slate-600">{d}</p></div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Common questions">
        <div className="divide-y divide-slate-100">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-3 first:pt-0" open>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-800">{q}<ArrowRight size={16} className="shrink-0 text-slate-400 transition group-open:rotate-90" /></summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </Section>

      <Callout title="Still stuck?">Contact the Eventegration team at <a className="font-semibold underline" href="https://eventegration.com" target="_blank" rel="noreferrer">eventegration.com</a> and we will help you get set up.</Callout>
    </div>
  );
}
