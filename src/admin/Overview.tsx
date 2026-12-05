import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, CalendarDays, Clock, Inbox, LayoutDashboard, MessageSquareText, Radio, Rocket, Smile, Star, Tablet, TrendingDown,
  TrendingUp, Tv, type LucideIcon,
} from 'lucide-react';
import type { AdminCtx } from './Admin';
import type { Device, Review } from '../lib/types';
import { computeInsights, hourLabel } from '../lib/insights';
import { timeAgo } from '../lib/util';
import { Badge, Empty, PageHeader, Section, Segmented, Stars } from './ui';
import { useSetupSteps } from './Guide';

type Range = '7' | '30' | '90';

export function OverviewPage({ ctx }: { ctx: AdminCtx }) {
  const { backend, site, fields, settings } = ctx;
  const [range, setRange] = useState<Range>('30');
  const [all, setAll] = useState<Review[] | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);

  const load = useCallback(async () => {
    const [r, d] = await Promise.all([backend.listReviews(site.id, { status: 'all', limit: 20000 }), backend.listDevices(site.id)]);
    setAll(r); setDevices(d);
  }, [backend, site.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => backend.subscribe(site.id, { onReview: () => load() }), [backend, site.id, load]);

  const ins = useMemo(() => (all ? computeInsights(all, fields, Number(range)) : null), [all, fields, range]);
  const setup = useSetupSteps(ctx, devices, all ?? []);
  const nameKey = fields.find((f) => f.type === 'text')?.key;
  const textKey = fields.find((f) => f.type === 'textarea')?.key;
  const ratingKey = fields.find((f) => f.type === 'rating')?.key;
  const onBoard = (all ?? []).filter((r) => (settings.moderation === 'manual' ? r.status === 'approved' : r.status === 'thrown' || r.status === 'approved')).length;

  return (
    <div className="space-y-6">
      <PageHeader icon={LayoutDashboard} title="Dashboard" desc={<>How guests at <b className="text-slate-700">{site.name}</b> feel, updated live as reviews land.</>}
        right={<Segmented value={range} onChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />} />

      {setup.done < setup.steps.length && (
        <Link to="/admin/setup" className="flex items-center gap-4 rounded-2xl border border-brand/20 bg-gradient-to-r from-brand to-[#1f7ae0] p-5 text-white shadow-lg shadow-brand/20 transition hover:brightness-110">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15"><Rocket size={24} /></div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Finish setting up — {setup.done} of {setup.steps.length} steps done</div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-accent" style={{ width: `${(setup.done / setup.steps.length) * 100}%` }} /></div>
          </div>
          <span className="hidden items-center gap-1 text-sm font-semibold sm:inline-flex">Continue<ArrowRight size={16} /></span>
        </Link>
      )}

      {!ins ? <div className="h-40 animate-pulse rounded-2xl bg-slate-200/60" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi icon={MessageSquareText} label="Reviews" value={ins.total.toLocaleString()} delta={pct(ins.total, ins.prevTotal)} sub={`vs previous ${range} days`} />
            <Kpi icon={Star} label="Average rating" value={ins.avg ? ins.avg.toFixed(1) : '—'} extra={ins.avg ? <Stars value={Math.round(ins.avg)} size={16} /> : null} delta={ins.avg && ins.prevAvg ? ((ins.avg - ins.prevAvg) / ins.prevAvg) * 100 : null} sub="out of 5" />
            <Kpi icon={Smile} label="Happy guests" value={ins.happy == null ? '—' : `${Math.round(ins.happy * 100)}%`} sub="gave 4 or 5 stars" bar={ins.happy ?? 0} />
            <Kpi icon={Tv} label="Today" value={String(ins.today)} sub={`${Math.min(onBoard, settings.board_count)} showing on the TV now`} />
          </div>

          {ins.total === 0 ? (
            <Empty icon={Inbox} title="No reviews in this period">Once guests start tossing their reviews, charts and trends appear here. Try a longer range above.</Empty>
          ) : (
            <>
              <div className="grid gap-6 xl:grid-cols-3">
                <div className="xl:col-span-2">
                  <Section icon={CalendarDays} title="Reviews per day" desc={ins.busiest ? `Busiest day: ${ins.busiest.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })} with ${ins.busiest.count} reviews.` : undefined}>
                    <BarChart data={ins.perDay.map((d) => ({ label: d.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), value: d.count }))} height={200} />
                  </Section>
                </div>
                <Section icon={Star} title="Rating breakdown" desc="How many guests gave each score.">
                  <div className="space-y-3">
                    {[5, 4, 3, 2, 1].map((n) => {
                      const c = ins.ratingDist[n - 1], tot = ins.ratingDist.reduce((a, b) => a + b, 0) || 1;
                      return (
                        <div key={n} className="flex items-center gap-3 text-sm">
                          <span className="inline-flex w-10 items-center gap-1 font-medium text-slate-700">{n}<Star size={13} className="fill-amber-400 text-amber-400" /></span>
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-400" style={{ width: `${(c / tot) * 100}%` }} /></div>
                          <span className="w-16 text-right tabular-nums text-slate-500">{c} <span className="text-slate-400">· {Math.round((c / tot) * 100)}%</span></span>
                        </div>
                      );
                    })}
                  </div>
                </Section>
              </div>

              <div className="grid gap-6 xl:grid-cols-3">
                <div className="xl:col-span-2">
                  <Section icon={Clock} title="When guests give feedback" desc={`Most reviews arrive around ${hourLabel(ins.byHour.indexOf(Math.max(...ins.byHour)))}. Keep the tablet staffed and charged at peak times.`}>
                    <BarChart data={ins.byHour.map((v, h) => ({ label: hourLabel(h), value: v }))} height={150} color="bg-sky-400" every={3} />
                  </Section>
                </div>
                <Section icon={MessageSquareText} title="What guests talk about" desc="Most-used words in written reviews.">
                  <div className="flex flex-wrap gap-2">
                    {ins.words.map((w, i) => (
                      <span key={w.word} className="rounded-full border border-slate-200 px-3 py-1 text-slate-700" style={{ fontSize: 12 + Math.max(0, 6 - i * 0.6), background: i < 3 ? 'rgba(0,80,155,.07)' : undefined }}>
                        {w.word} <span className="text-xs text-slate-400">{w.count}</span>
                      </span>
                    ))}
                    {ins.words.length === 0 && <span className="text-sm text-slate-400">No written answers yet.</span>}
                  </div>
                </Section>
              </div>

              {ins.choices.map(({ field, counts }) => {
                const tot = counts.reduce((a, b) => a + b.count, 0) || 1;
                return (
                  <Section key={field.id} icon={TrendingUp} title={field.label} desc="Answers to this multiple-choice question.">
                    <div className="grid gap-x-10 gap-y-3 md:grid-cols-2">
                      {counts.map((c, i) => (
                        <div key={c.option} className="text-sm">
                          <div className="mb-1 flex justify-between"><span className="font-medium text-slate-700">{c.option}</span><span className="tabular-nums text-slate-500">{c.count} · {Math.round((c.count / tot) * 100)}%</span></div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${i === 0 ? 'bg-brand' : 'bg-brand/50'}`} style={{ width: `${(c.count / tot) * 100}%` }} /></div>
                        </div>
                      ))}
                    </div>
                  </Section>
                );
              })}
            </>
          )}

          <div className="grid gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <Section icon={Inbox} title="Latest reviews" right={<Link to="/admin/reviews" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">See all<ArrowRight size={14} /></Link>}>
                <div className="divide-y divide-slate-100">
                  {(all ?? []).slice(0, 5).map((r) => (
                    <div key={r.id} className="flex gap-4 py-3 first:pt-0 last:pb-0">
                      <span className="mt-0.5 h-10 w-10 shrink-0 rounded-lg border border-black/5 shadow-sm" style={{ background: r.paper_color }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-semibold text-slate-800">{nameKey ? String(r.answers[nameKey] ?? 'Guest') : 'Guest'}</span>
                          {ratingKey && r.answers[ratingKey] != null && <Stars value={Number(r.answers[ratingKey])} />}
                          <span className="text-xs text-slate-400">{timeAgo(r.created_at)}</span>
                        </div>
                        {textKey && <p className="mt-0.5 truncate text-sm text-slate-600">{String(r.answers[textKey] ?? '')}</p>}
                      </div>
                    </div>
                  ))}
                  {(all ?? []).length === 0 && <div className="text-sm text-slate-400">No reviews yet.</div>}
                </div>
              </Section>
            </div>
            <Section icon={Radio} title="Devices" right={<Link to="/admin/sites" className="text-sm font-medium text-brand hover:underline">Manage</Link>}>
              <div className="space-y-3">
                {devices.length === 0 && <div className="text-sm text-slate-500">No tablet or TV connected yet. Follow the <Link to="/admin/setup" className="font-medium text-brand underline">setup guide</Link>.</div>}
                {devices.map((d) => {
                  const on = !!d.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < 11 * 60_000;
                  const Icon = d.role === 'kiosk' ? Tablet : Tv;
                  return (
                    <div key={d.id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                      <div className="grid h-9 w-9 place-items-center rounded-lg bg-white text-slate-600 shadow-sm"><Icon size={18} /></div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-800">{d.name}</div>
                        <div className="text-xs text-slate-500">{d.role === 'kiosk' ? 'Tablet' : 'TV'} · seen {timeAgo(d.last_seen_at)}</div>
                      </div>
                      <Badge tone={on ? 'green' : 'slate'}>{on ? 'Online' : 'Offline'}</Badge>
                    </div>
                  );
                })}
              </div>
            </Section>
          </div>
        </>
      )}
    </div>
  );
}

const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : null);

export function Kpi({ icon: Icon, label, value, sub, delta, extra, bar }: { icon: LucideIcon; label: string; value: string; sub?: string; delta?: number | null; extra?: React.ReactNode; bar?: number }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,.04)] sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 sm:text-sm">{label}</span>
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand sm:h-9 sm:w-9"><Icon size={17} /></div>
      </div>
      <div className="mt-1 flex flex-wrap items-end gap-x-3 sm:mt-2">
        <span className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{value}</span>
        {extra && <span className="mb-1 sm:mb-1.5">{extra}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
        {delta != null && isFinite(delta) && (
          <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold ${delta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
            {delta >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{Math.abs(delta).toFixed(0)}%
          </span>
        )}
        {sub}
      </div>
      {bar != null && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${bar * 100}%` }} /></div>}
    </div>
  );
}

export function BarChart({ data, height, color = 'bg-brand', every }: { data: { label: string; value: number }[]; height: number; color?: string; every?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = every ?? Math.max(1, Math.ceil(data.length / 10));
  const ticks = [max, Math.round(max / 2), 0];
  return (
    <div className="flex gap-3">
      <div className="flex flex-col justify-between pb-6 text-right text-[11px] tabular-nums text-slate-400" style={{ height }}>{ticks.map((t, i) => <span key={i}>{t}</span>)}</div>
      <div className="min-w-0 flex-1">
        <div className="relative flex items-end gap-[3px] border-b border-slate-200" style={{ height: height - 24 }}>
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-slate-100" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100" />
          {data.map((d, i) => (
            <div key={i} title={`${d.label}: ${d.value}`} className="group relative flex h-full w-0 flex-1 items-end">
              <div className={`w-full rounded-t-[4px] ${color} opacity-85 transition group-hover:opacity-100`} style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 3 : 0 }} />
            </div>
          ))}
        </div>
        <div className="flex gap-[3px] pt-1.5">
          {data.map((d, i) => <div key={i} className="w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-slate-400">{i % step === 0 ? d.label : ''}</div>)}
        </div>
      </div>
    </div>
  );
}
