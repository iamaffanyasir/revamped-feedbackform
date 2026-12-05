import type { FormField, Review } from './types';

const DAY = 864e5;
const STOP = new Set(('a an and are as at be been but by for from had has have i if in into is it its me my of on or our so that the their them then there they this to too was we were what when which who will with you your all just very really more most much not no yes one also can get got had out up about would could than been did do does dont its im ive us little bit though even').split(' '));

export interface Insights {
  total: number;
  prevTotal: number;
  avg: number | null;
  prevAvg: number | null;
  happy: number | null; // share of 4–5 star reviews
  today: number;
  perDay: { date: Date; count: number }[];
  ratingDist: number[]; // index 0 = 1 star
  byHour: number[]; // 24 buckets
  choices: { field: FormField; counts: { option: string; count: number }[] }[];
  words: { word: string; count: number }[];
  busiest: { date: Date; count: number } | null;
}

export function computeInsights(all: Review[], fields: FormField[], days: number): Insights {
  const now = Date.now();
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const from = startOfToday.getTime() - (days - 1) * DAY;
  const prevFrom = from - days * DAY;
  const t = (r: Review) => new Date(r.created_at).getTime();
  const cur = all.filter((r) => t(r) >= from && t(r) <= now);
  const prev = all.filter((r) => t(r) >= prevFrom && t(r) < from);

  const rating = fields.find((f) => f.type === 'rating');
  const ratings = (rs: Review[]) => (rating ? rs.map((r) => Number(r.answers[rating.key])).filter((n) => n >= 1 && n <= 5) : []);
  const avgOf = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null);
  const curR = ratings(cur);

  const perDay = Array.from({ length: days }, (_, i) => ({ date: new Date(from + i * DAY), count: 0 }));
  for (const r of cur) { const i = Math.floor((t(r) - from) / DAY); if (perDay[i]) perDay[i].count++; }

  const ratingDist = [0, 0, 0, 0, 0];
  for (const n of curR) ratingDist[n - 1]++;

  const byHour = Array(24).fill(0) as number[];
  for (const r of cur) byHour[new Date(r.created_at).getHours()]++;

  const choices = fields.filter((f) => f.type === 'select').map((field) => {
    const m = new Map<string, number>(field.options.map((o) => [o, 0]));
    for (const r of cur) { const v = r.answers[field.key]; if (v) m.set(String(v), (m.get(String(v)) ?? 0) + 1); }
    return { field, counts: [...m].map(([option, count]) => ({ option, count })).sort((a, b) => b.count - a.count) };
  });

  const textKeys = fields.filter((f) => f.type === 'textarea').map((f) => f.key);
  const wc = new Map<string, number>();
  for (const r of cur) for (const k of textKeys) {
    for (const w of String(r.answers[k] ?? '').toLowerCase().replace(/[^a-z\s']/g, ' ').split(/\s+/)) {
      const x = w.replace(/'/g, '');
      if (x.length > 3 && !STOP.has(x)) wc.set(x, (wc.get(x) ?? 0) + 1);
    }
  }
  const words = [...wc].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count).slice(0, 14);

  const busiest = perDay.reduce<{ date: Date; count: number } | null>((b, d) => (d.count > (b?.count ?? 0) ? d : b), null);

  return {
    total: cur.length, prevTotal: prev.length,
    avg: avgOf(curR), prevAvg: avgOf(ratings(prev)),
    happy: curR.length ? curR.filter((n) => n >= 4).length / curR.length : null,
    today: all.filter((r) => t(r) >= startOfToday.getTime()).length,
    perDay, ratingDist, byHour, choices, words, busiest,
  };
}

export const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
