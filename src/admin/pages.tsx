import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlignLeft, ArrowDown, ArrowUp, CalendarDays, Check, ChevronDown, CircleDot, Download, Eye, EyeOff, FileSpreadsheet, FileText, Gauge,
  Hash, Image as ImageIcon, Inbox, KeyRound, LayoutGrid, ListChecks, Lock, LogOut, Mail, Monitor, Palette, Phone, Plus, Search,
  ShieldCheck, Shuffle, Star, Tablet, TextCursorInput, Trash2, Tv, Type, Upload, UserRound, type LucideIcon,
} from 'lucide-react';
import type { AdminCtx } from './Admin';
import { Badge, Btn, Callout, Empty, PageHeader, Row, Section, Segmented, Stars, Toggle, inputCls } from './ui';
import { isContactField } from '../lib/defaults';
import { exportCsv, exportXlsx } from '../lib/export';
import type { Device, FieldType, FormField, Review, ReviewStatus } from '../lib/types';
import { randomPastel, resizeImage, timeAgo, uid } from '../lib/util';
import { PAPER_FONTS, paperFont } from '../lib/fonts';
import { DeviceLinks } from './DeviceLinks';

type P = { ctx: AdminCtx };

// ---------------------------------------------------------------- Look & feel
export function AppearancePage({ ctx }: P) {
  const { settings: s, patch, backend, site } = ctx;
  const [busy, setBusy] = useState<'' | 'tablet' | 'board'>('');
  const palette = useMemo(() => Array.from({ length: 10 }, randomPastel), []);

  const upload = async (kind: 'tablet' | 'board', file?: File) => {
    if (!file) return;
    setBusy(kind);
    try {
      const url = await backend.uploadWallpaper(site.id, kind, await resizeImage(file, 1920));
      patch(kind === 'tablet' ? { tablet_wallpaper_url: url, tablet_bg_mode: 'image' } : { board_wallpaper_url: url });
    } catch (e) { alert((e as Error).message); } finally { setBusy(''); }
  };

  return (
    <div className="space-y-6">
      <PageHeader icon={Palette} title="Look & feel" desc="Make the tablet and TV match your event. Every change shows on the real screens within a second." />
      <Section icon={Eye} title="Live preview" desc="Exactly what guests see right now.">
        <div className="grid gap-5 lg:grid-cols-[1fr_1.7fr]">
          <Preview src={`/kiosk?preview=1&site=${site.id}`} w={800} h={1280} label="Tablet" icon={Tablet} />
          <Preview src={`/board?preview=1&site=${site.id}`} w={1920} h={1080} label="TV" icon={Tv} />
        </div>
      </Section>
      <Section icon={Tablet} title="Tablet">
        <Row label="Background" hint="Black keeps the focus on the paper. A wallpaper adds your branding.">
          <Segmented value={s.tablet_bg_mode} onChange={(v) => patch({ tablet_bg_mode: v })} options={[{ value: 'black', label: 'Plain black', icon: CircleDot }, { value: 'image', label: 'Wallpaper', icon: ImageIcon }]} />
        </Row>
        <Row label="Tablet wallpaper" hint="Portrait images look best. We resize large photos for you.">
          <Wallpaper url={s.tablet_wallpaper_url} busy={busy === 'tablet'} onFile={(f) => upload('tablet', f)} onClear={() => patch({ tablet_wallpaper_url: null, tablet_bg_mode: 'black' })} />
        </Row>
        <Row label="Paper colour" hint="Random gives each guest a soft pastel sheet. The TV shows the same colour.">
          <div className="space-y-3">
            <Segmented value={s.paper_color_mode} onChange={(v) => patch({ paper_color_mode: v })} options={[{ value: 'fixed', label: 'One colour', icon: Palette }, { value: 'random', label: 'Random pastel', icon: Shuffle }]} />
            {s.paper_color_mode === 'fixed' ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="relative h-10 w-10 cursor-pointer overflow-hidden rounded-full border border-slate-200 shadow-sm" title="Custom colour" style={{ background: s.paper_color }}>
                  <input type="color" value={s.paper_color} onChange={(e) => patch({ paper_color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
                {['#fdf6e3', '#ffffff', '#fff3c4', '#e7f3ff', '#fde2e4', '#e2f0cb'].map((c) => (
                  <button key={c} onClick={() => patch({ paper_color: c })} title={c} className={`grid h-9 w-9 place-items-center rounded-full border shadow-sm ${s.paper_color === c ? 'border-brand ring-2 ring-brand/30' : 'border-slate-200'}`} style={{ background: c }}>
                    {s.paper_color === c && <Check size={16} className="text-brand" strokeWidth={3} />}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex gap-1.5">{palette.map((c, i) => <span key={i} className="h-8 w-8 rounded-full border border-black/5 shadow-sm" style={{ background: c }} />)}</div>
            )}
          </div>
        </Row>
      </Section>
      <Section icon={Tv} title="TV">
        <Row label="TV wallpaper" hint="Landscape, 1920 × 1080 is ideal. Without one, the TV uses a warm dark background.">
          <Wallpaper url={s.board_wallpaper_url} busy={busy === 'board'} onFile={(f) => upload('board', f)} onClear={() => patch({ board_wallpaper_url: null })} wide />
        </Row>
        <Row label="3D quality" hint="Choose Low for older tablets and cheap TV sticks: simpler paper, no shadows.">
          <Segmented value={s.quality} onChange={(v) => patch({ quality: v })} options={[{ value: 'high', label: 'High', icon: Gauge }, { value: 'low', label: 'Low (faster)', icon: Gauge }]} />
        </Row>
      </Section>
    </div>
  );
}

function Preview({ src, w, h, label, icon: Icon }: { src: string; w: number; h: number; label: string; icon: LucideIcon }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.2);
  useEffect(() => {
    if (!box) return;
    const ro = new ResizeObserver(() => setScale(box.clientWidth / w));
    ro.observe(box);
    return () => ro.disconnect();
  }, [box, w]);
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400"><Icon size={14} />{label}</div>
      <div className="rounded-[20px] bg-slate-900 p-2 shadow-xl shadow-slate-900/20">
        <div ref={setBox} className="relative overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${w} / ${h}`, maxHeight: 520 }}>
          <iframe src={src} title={label} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: w, height: h, transform: `scale(${scale})` }} />
        </div>
      </div>
    </div>
  );
}

function Wallpaper({ url, busy, onFile, onClear, wide }: { url: string | null; busy: boolean; onFile: (f?: File) => void; onClear: () => void; wide?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className={`grid shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 bg-cover bg-center text-slate-400 ${wide ? 'h-20 w-36' : 'h-24 w-20'}`} style={url ? { backgroundImage: `url("${url}")` } : undefined}>
        {!url && <ImageIcon size={22} />}
      </div>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
        <Upload size={16} />{busy ? 'Uploading…' : url ? 'Replace image' : 'Upload image'}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {url && <Btn kind="ghost" icon={Trash2} onClick={onClear}>Remove</Btn>}
    </div>
  );
}

// ---------------------------------------------------------------- Form builder
const TYPES: { value: FieldType; label: string; icon: LucideIcon; hint: string }[] = [
  { value: 'text', label: 'Short text', icon: TextCursorInput, hint: 'A name or a few words' },
  { value: 'textarea', label: 'Long text', icon: AlignLeft, hint: 'The review itself' },
  { value: 'rating', label: 'Star rating', icon: Star, hint: '1 to 5 stars' },
  { value: 'select', label: 'Multiple choice', icon: ListChecks, hint: 'Pick one option' },
  { value: 'phone', label: 'Phone', icon: Phone, hint: 'Never shown on the TV' },
  { value: 'email', label: 'Email', icon: Mail, hint: 'Never shown on the TV' },
];
const typeOf = (t: FieldType) => TYPES.find((x) => x.value === t)!;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'field';

export function FormPage({ ctx }: P) {
  const [list, setList] = useState<FormField[]>(ctx.fields);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [optText, setOptText] = useState<Record<string, string>>({});
  const [panel, setPanel] = useState<'add' | 'font' | ''>('add');
  const toggle = (k: 'add' | 'font') => setPanel((p) => (p === k ? '' : k));
  useEffect(() => { setList(ctx.fields); setDirty(false); }, [ctx.fields]);
  const existing = new Set(ctx.fields.map((f) => f.id));

  const upd = (id: string, p: Partial<FormField>) => { setList((l) => l.map((f) => (f.id === id ? { ...f, ...p } : f))); setDirty(true); };
  const move = (i: number, d: number) => { setList((l) => { const n = [...l]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; }); setDirty(true); };
  const add = (type: FieldType = 'text') => {
    const keys = new Set(list.map((f) => f.key));
    let key = 'question', k = 1;
    while (keys.has(key)) key = `question_${++k}`;
    setList((l) => [...l, { id: uid(), site_id: ctx.site.id, key, label: 'New question', type, required: false, options: type === 'select' ? ['Option 1', 'Option 2'] : [], sort_order: l.length, show_on_board: !isContactField({ type }) }]);
    setDirty(true);
  };

  const save = async () => {
    const keys = list.map((f) => f.key);
    if (new Set(keys).size !== keys.length) return alert('Two questions have the same internal name. Rename one of them.');
    setBusy(true);
    try { await ctx.saveFields(list.map((f) => (isContactField(f) ? { ...f, show_on_board: false } : f))); setDirty(false); }
    catch (e) { alert((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader icon={ListChecks} title="Form builder" desc="The questions printed on the paper. Guests answer them on the tablet, top to bottom."
        right={<><Btn icon={Plus} onClick={() => add()}>Add question</Btn><Btn kind="primary" icon={Check} disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : dirty ? 'Save form' : 'Saved'}</Btn></>} />
      {dirty && <Callout tone="warn">You have unsaved changes. Press <b>Save form</b> to update the tablet.</Callout>}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {list.map((f, i) => {
            const T = typeOf(f.type);
            return (
              <div key={f.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-4">
                  <div className="flex flex-col items-center gap-1">
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand"><T.icon size={18} /></div>
                    <span className="text-[11px] font-bold text-slate-400">Q{i + 1}</span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="grid gap-3 xl:grid-cols-[1fr_200px]">
                      <label className="block"><span className="mb-1 block text-xs font-medium text-slate-500">Question shown to guests</span>
                        <input className={inputCls} value={f.label} placeholder="e.g. Your name" onChange={(e) => upd(f.id, existing.has(f.id) ? { label: e.target.value } : { label: e.target.value, key: slug(e.target.value) })} />
                      </label>
                      <label className="block"><span className="mb-1 block text-xs font-medium text-slate-500">Answer type</span>
                        <div className="relative">
                          <select className={`${inputCls} appearance-none pr-9`} value={f.type} onChange={(e) => { const type = e.target.value as FieldType; upd(f.id, { type, show_on_board: isContactField({ type }) ? false : f.show_on_board }); }}>
                            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                          </select>
                          <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        </div>
                      </label>
                    </div>
                    {f.type === 'select' && (
                      <label className="block"><span className="mb-1 block text-xs font-medium text-slate-500">Choices (separate with commas)</span>
                        <input className={inputCls} placeholder="Keynotes, Workshops, Networking" value={optText[f.id] ?? f.options.join(', ')}
                          onChange={(e) => { setOptText((o) => ({ ...o, [f.id]: e.target.value })); upd(f.id, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }); }} />
                      </label>
                    )}
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                      <label className="flex items-center gap-2"><Toggle checked={f.required} onChange={(v) => upd(f.id, { required: v })} />Required</label>
                      <label className="flex items-center gap-2"><Toggle checked={f.show_on_board && !isContactField(f)} disabled={isContactField(f)} onChange={(v) => upd(f.id, { show_on_board: v })} />Show on TV</label>
                      {isContactField(f) && <Badge tone="green" icon={ShieldCheck}>Private: never on the TV</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Btn small kind="ghost" icon={ArrowUp} title="Move up" disabled={i === 0} onClick={() => move(i, -1)} />
                    <Btn small kind="ghost" icon={ArrowDown} title="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)} />
                    <Btn small kind="ghost" icon={Trash2} title="Delete question" onClick={() => { setList((l) => l.filter((x) => x.id !== f.id)); setDirty(true); }} />
                  </div>
                </div>
              </div>
            );
          })}
          {list.length === 0 && <Empty icon={ListChecks} title="No questions yet">Add at least one question so guests have something to write.</Empty>}
        </div>
        <aside className="order-first space-y-3 lg:order-none lg:sticky lg:top-20 lg:self-start lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          <Fold step={1} icon={Plus} title="Add a question" sub="Pick what guests should answer." open={panel === 'add'} onToggle={() => toggle('add')}>
            <div className="grid gap-1.5">
              {TYPES.map((t) => (
                <button key={t.value} type="button" onClick={() => add(t.value)} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 text-left transition hover:border-brand/40 hover:bg-brand/5">
                  <t.icon size={18} className="shrink-0 text-brand" />
                  <div className="min-w-0"><div className="text-sm font-semibold text-slate-800">{t.label}</div><div className="truncate text-xs text-slate-500">{t.hint}</div></div>
                  <Plus size={16} className="ml-auto shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          </Fold>
          <FontPicker ctx={ctx} open={panel === 'font'} onToggle={() => toggle('font')} />
          <section className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,.04)]">
            <div className="flex items-center gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">3</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900">Save the form</div>
                <div className="text-xs text-slate-500">{dirty ? 'You have unsaved changes.' : 'Everything is saved.'}</div>
              </div>
              <Btn small kind="primary" icon={Check} disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}</Btn>
            </div>
            <p className="mt-2.5 text-xs text-slate-500">The font saves as soon as you pick it. Long forms shrink to fit the paper, but three or four questions read best.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Fold({ step, icon: Icon, title, sub, preview, open, onToggle, children }: { step: number; icon: LucideIcon; title: string; sub?: React.ReactNode; preview?: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,.04)]">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{step}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><Icon size={15} className="text-brand" />{title}</div>
          {sub && <div className="mt-0.5 truncate text-xs text-slate-500">{sub}</div>}
        </div>
        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {!open && preview && <div className="px-4 pb-3.5">{preview}</div>}
      {open && <div className="border-t border-slate-100 p-3">{children}</div>}
    </section>
  );
}

function FontPicker({ ctx, open, onToggle }: P & { open: boolean; onToggle: () => void }) {
  const cur = paperFont(ctx.settings.form_font);
  const sample = (f: typeof cur, px = 22) => <div className="truncate leading-tight text-[#1d3f8f]" style={{ fontFamily: f.family, fontWeight: f.bold, fontSize: px * f.scale }}>How was the event?</div>;
  return (
    <Fold step={2} icon={Type} title="Paper font" open={open} onToggle={onToggle} sub={<>Now: <b className="font-semibold text-slate-700">{cur.name}</b> · tap to change</>}
      preview={<div className="rounded-xl border border-slate-200 bg-[#fdf6e3] px-3 py-2">{sample(cur)}</div>}>
      <p className="mb-3 px-1 text-xs text-slate-500">Used on the tablet form and the TV cards. Saved instantly.</p>
      {(['Handwritten', 'Standard'] as const).map((g) => (
        <div key={g} className="mb-3 last:mb-0">
          <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g === 'Handwritten' ? 'Handwritten' : 'Standard (website fonts)'}</div>
          <div className="grid gap-1.5">
            {PAPER_FONTS.filter((f) => f.group === g).map((f) => {
              const on = f.id === cur.id;
              return (
                <button key={f.id} type="button" onClick={() => ctx.patch({ form_font: f.id })} aria-pressed={on}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${on ? 'border-brand bg-brand/5 ring-4 ring-brand/10' : 'border-slate-200 hover:border-brand/40 hover:bg-slate-50'}`}>
                  <div className="min-w-0 flex-1">
                    {sample(f)}
                    <div className="mt-0.5 truncate text-xs text-slate-500"><b className="font-semibold text-slate-700">{f.name}</b> · {f.style}</div>
                  </div>
                  {on ? <Check size={18} strokeWidth={3} className="shrink-0 text-brand" /> : <span className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-slate-300" />}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </Fold>
  );
}

// ---------------------------------------------------------------- Text
export function TextPage({ ctx }: P) {
  const { settings: s, patch } = ctx;
  const field = (k: 'heading' | 'subheading' | 'board_title' | 'thank_you_text', max: number, ph: string) => (
    <div className="relative">
      <input className={`${inputCls} pr-16`} value={s[k]} maxLength={max} placeholder={ph} onChange={(e) => patch({ [k]: e.target.value })} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums text-slate-400">{s[k].length}/{max}</span>
    </div>
  );
  return (
    <div className="space-y-6">
      <PageHeader icon={Type} title="Text & wording" desc="The words guests read on the paper and the TV. Saved as you type." />
      <Section icon={Tablet} title="On the paper (tablet)">
        <Row label="Heading" hint="The big handwritten line at the top of the paper.">{field('heading', 60, 'How was the event?')}</Row>
        <Row label="Subheading" hint="A short line underneath. Leave empty to hide it.">{field('subheading', 80, 'Write it, crumple it, toss it!')}</Row>
        <Row label="Thank-you message" hint="Pops up on the tablet after the guest throws their paper.">{field('thank_you_text', 40, 'Thank you!')}</Row>
      </Section>
      <Section icon={Tv} title="On the TV">
        <Row label="Board title" hint="Shown across the top of the TV, above the wall of reviews.">{field('board_title', 60, 'What our guests say')}</Row>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- Board
export function BoardPage({ ctx }: P) {
  const { settings: s, patch } = ctx;
  return (
    <div className="space-y-6">
      <PageHeader icon={Tv} title="TV board" desc="How the wall of reviews behaves on the big screen." />
      <Section icon={LayoutGrid} title="Wall">
        <Row label="Reviews on the wall" hint="When a new review lands, the oldest one crumples and leaves.">
          <div className="flex items-center gap-4">
            <input type="range" min={6} max={20} value={s.board_count} onChange={(e) => patch({ board_count: Number(e.target.value) })} className="w-64 accent-[#00509b]" />
            <span className="grid h-10 w-12 place-items-center rounded-xl bg-slate-100 text-lg font-bold text-slate-900">{s.board_count}</span>
          </div>
        </Row>
        <Row label="Layout" hint="Scatter looks like a real cork board. Grid is tidy and easy to read from far away.">
          <Segmented value={s.board_layout} onChange={(v) => patch({ board_layout: v })} options={[{ value: 'scatter', label: 'Cork-board scatter', icon: Shuffle }, { value: 'grid', label: 'Neat grid', icon: LayoutGrid }]} />
        </Row>
      </Section>
      <Section icon={ShieldCheck} title="Safety">
        <Row label="Moderation" hint="Approve first: reviews wait in Reviews until you approve them, then fly onto the TV.">
          <Segmented value={s.moderation} onChange={(v) => patch({ moderation: v })} options={[{ value: 'auto', label: 'Show instantly', icon: Eye }, { value: 'manual', label: 'Approve first', icon: Lock }]} />
        </Row>
        <Row label="Staff PIN" hint="Tap the top-left corner of the tablet or TV five times, then enter this PIN to open the staff menu.">
          <div className="flex items-center gap-3">
            <div className="relative w-40">
              <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${inputCls} pl-9 font-mono tracking-[0.3em]`} inputMode="numeric" value={s.exit_pin} maxLength={8} onChange={(e) => patch({ exit_pin: e.target.value.replace(/\D/g, '') })} />
            </div>
            {s.exit_pin === '1234' && <Badge tone="amber">Change the default PIN</Badge>}
          </div>
        </Row>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- Reviews
const STATUS: Record<ReviewStatus, { label: string; tone: 'slate' | 'blue' | 'green' | 'red'; icon: LucideIcon }> = {
  submitted: { label: 'Not thrown', tone: 'slate', icon: FileText },
  thrown: { label: 'Thrown', tone: 'blue', icon: Tv },
  approved: { label: 'Approved', tone: 'green', icon: Check },
  hidden: { label: 'Hidden', tone: 'red', icon: EyeOff },
};

export function ReviewsPage({ ctx }: P) {
  const { backend, site, fields, settings } = ctx;
  const [rows, setRows] = useState<Review[] | null>(null);
  const [q, setQ] = useState({ search: '', from: '', to: '', status: 'all' as ReviewStatus | 'all' });
  const [shown, setShown] = useState(30);
  useEffect(() => setShown(30), [q]);

  const load = useCallback(async () => {
    setRows(await backend.listReviews(site.id, {
      search: q.search, status: q.status, limit: 500,
      from: q.from ? new Date(q.from).toISOString() : undefined,
      to: q.to ? new Date(`${q.to}T23:59:59`).toISOString() : undefined,
    }));
  }, [backend, site.id, q]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => backend.subscribe(site.id, { onReview: () => load() }), [backend, site.id, load]);

  const act = async (r: Review, status: ReviewStatus | 'delete') => {
    if (status === 'delete') { if (!confirm('Delete this review for good?')) return; await backend.deleteReview(r.id); }
    else await backend.setReviewStatus(r.id, status);
    load();
  };

  const labelOf = (k: string) => fields.find((f) => f.key === k)?.label ?? k;
  const typeOfKey = (k: string) => fields.find((f) => f.key === k)?.type;

  return (
    <div className="space-y-6">
      <PageHeader icon={Inbox} title="Reviews" desc={settings.moderation === 'manual' ? 'Approval is on: approve a review to send it to the TV.' : 'Reviews go to the TV as soon as they are thrown. Hide one to take it down instantly.'} />
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4 md:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative col-span-2 md:col-span-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${inputCls} pl-9`} placeholder="Search names and words…" value={q.search} onChange={(e) => setQ({ ...q, search: e.target.value })} /></div>
        <input type="date" aria-label="From" className={inputCls} value={q.from} onChange={(e) => setQ({ ...q, from: e.target.value })} />
        <input type="date" aria-label="To" className={inputCls} value={q.to} onChange={(e) => setQ({ ...q, to: e.target.value })} />
        <select className={`${inputCls} col-span-2 md:col-span-1`} value={q.status} onChange={(e) => setQ({ ...q, status: e.target.value as ReviewStatus | 'all' })}>
          <option value="all">All reviews</option>
          {(Object.keys(STATUS) as ReviewStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </select>
      </div>
      {!rows ? <div className="h-40 animate-pulse rounded-2xl bg-slate-200/60" /> : rows.length === 0 ? <Empty icon={Inbox} title="No reviews match">Try clearing the search or the dates.</Empty> : (
        <>
          <div className="text-sm text-slate-500">{rows.length} review{rows.length === 1 ? '' : 's'}</div>
          <div className="space-y-3">
            {rows.slice(0, shown).map((r) => {
              const st = STATUS[r.status];
              return (
                <div key={r.id} className="flex flex-wrap gap-x-4 gap-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-nowrap sm:p-5">
                  <span className="mt-1 h-10 w-10 sm:h-12 sm:w-12 shrink-0 rotate-[-3deg] rounded-lg border border-black/5 shadow" style={{ background: r.paper_color }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <Badge tone={st.tone} icon={st.icon}>{st.label}</Badge>
                      <span className="inline-flex items-center gap-1"><CalendarDays size={12} />{new Date(r.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    </div>
                    <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[160px_1fr]">
                      {Object.entries(r.answers).filter(([k]) => !k.startsWith('__')).map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="flex items-center gap-1.5 text-slate-400">{isContactField({ type: typeOfKey(k) ?? 'text' }) && <Lock size={12} />}{labelOf(k)}</dt>
                          <dd className="break-words text-slate-800">{typeOfKey(k) === 'rating' ? <Stars value={Number(v)} size={16} /> : String(v)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                  <div className="flex w-full shrink-0 flex-wrap justify-end gap-1.5 border-t border-slate-100 pt-3 sm:w-auto sm:flex-col sm:justify-start sm:border-0 sm:pt-0">
                    {r.status === 'hidden' ? <Btn small icon={Eye} onClick={() => act(r, settings.moderation === 'manual' ? 'approved' : 'thrown')}>Show again</Btn>
                      : settings.moderation === 'manual' && r.status === 'thrown' && <Btn small kind="primary" icon={Check} onClick={() => act(r, 'approved')}>Approve</Btn>}
                    {r.status !== 'hidden' && <Btn small icon={EyeOff} onClick={() => act(r, 'hidden')}>Hide</Btn>}
                    <Btn small kind="danger" icon={Trash2} onClick={() => act(r, 'delete')}>Delete</Btn>
                  </div>
                </div>
              );
            })}
          </div>
          {rows.length > shown && <div className="flex justify-center"><Btn onClick={() => setShown((n) => n + 30)}>Show 30 more ({rows.length - shown} left)</Btn></div>}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Export
export function ExportPage({ ctx }: P) {
  const { backend, site, fields } = ctx;
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);

  const run = async (fmt: 'csv' | 'xlsx') => {
    setBusy(true);
    try {
      const rows = await backend.listReviews(site.id, { from: new Date(from).toISOString(), to: new Date(`${to}T23:59:59`).toISOString(), status: 'all' });
      if (!rows.length) return alert('No reviews in that range.');
      const name = `reviews-${site.name.replace(/\W+/g, '-').toLowerCase()}-${from}-to-${to}`;
      if (fmt === 'csv') exportCsv(rows, fields, name); else await exportXlsx(rows, fields, name);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader icon={Download} title="Export" desc="Download every review as a spreadsheet. Each question becomes a column, with the date and time." />
      <Section icon={CalendarDays} title="Choose dates">
        <div className="flex flex-wrap items-center gap-3">
          <input type="date" className={`${inputCls} w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-slate-400">to</span>
          <input type="date" className={`${inputCls} w-auto`} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </Section>
      <div className="grid gap-4 md:grid-cols-2">
        <button disabled={busy} onClick={() => run('xlsx')} className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/40 disabled:opacity-50">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700"><FileSpreadsheet size={24} /></div>
          <div className="flex-1"><div className="font-semibold text-slate-900">Excel (.xlsx)</div><div className="text-sm text-slate-500">Opens in Excel, Numbers and Google Sheets.</div></div>
          <Download size={18} className="text-slate-400" />
        </button>
        <button disabled={busy} onClick={() => run('csv')} className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-sm transition hover:border-sky-300 hover:bg-sky-50/40 disabled:opacity-50">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-100 text-sky-700"><FileText size={24} /></div>
          <div className="flex-1"><div className="font-semibold text-slate-900">CSV</div><div className="text-sm text-slate-500">Plain text, for importing into a CRM or other tools.</div></div>
          <Download size={18} className="text-slate-400" />
        </button>
      </div>
      <Callout tone="warn" title="Handle with care">Exports include phone numbers and emails if your form asks for them. Store the file safely and delete it when you no longer need it.</Callout>
    </div>
  );
}

// ---------------------------------------------------------------- Sites
export function SitesPage({ ctx }: { ctx: Pick<AdminCtx, 'backend' | 'profile' | 'sites' | 'reloadSites'> }) {
  const { backend, profile, sites, reloadSites } = ctx;
  const [devices, setDevices] = useState<Record<string, Device[]>>({});
  const [name, setName] = useState('');
  useEffect(() => {
    Promise.all(sites.map(async (s) => [s.id, await backend.listDevices(s.id)] as const)).then((e) => setDevices(Object.fromEntries(e)));
  }, [backend, sites]);
  const max = profile.org?.max_sites ?? Infinity;

  return (
    <div className="space-y-6">
      <PageHeader icon={Monitor} title="Sites & devices" desc={<>A site is one event space with its own tablet and TV, form and wall. Your plan allows <b className="text-slate-700">{Number.isFinite(max) ? max : 'unlimited'} site{max === 1 ? '' : 's'}</b>; you are using {sites.length}.</>} />
      <div className="grid gap-4 lg:grid-cols-2">
        {sites.map((s) => (
          <div key={s.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <label className="block"><span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500"><Hash size={12} />Site name (click to rename)</span>
              <input className={`${inputCls} font-semibold`} defaultValue={s.name} onBlur={async (e) => { if (e.target.value.trim() && e.target.value !== s.name) { await backend.renameSite(s.id, e.target.value.trim()); reloadSites(); } }} />
            </label>
            <div className="mt-4">
              <div className="mb-2 text-xs font-medium text-slate-500">Short links: type one in the device's browser. It connects to this site by itself; sign in once the first time.</div>
              <DeviceLinks site={s} />
            </div>
            <div className="mt-4 space-y-2">
              <div className="text-xs font-medium text-slate-500">Connected devices</div>
              {(devices[s.id] ?? []).length === 0 && <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">No devices yet. Open the tablet link on the tablet and the TV link on the TV.</div>}
              {(devices[s.id] ?? []).map((d) => {
                const fresh = d.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < 11 * 60_000;
                const Icon = d.role === 'kiosk' ? Tablet : Tv;
                return (
                  <div key={d.id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-white text-slate-600 shadow-sm"><Icon size={18} /></div>
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-800">{d.name}</div><div className="text-xs text-slate-500">{d.role === 'kiosk' ? 'Tablet' : 'TV'} · last seen {timeAgo(d.last_seen_at)}</div></div>
                    <Badge tone={fresh ? 'green' : 'slate'}>{fresh ? 'Online' : 'Offline'}</Badge>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {!profile.org_id && (
        <Callout tone="warn">You're signed in as the super-admin, which has no organisation of its own. Create a client under <a href="/super" className="font-semibold underline">Super-admin</a> first; you can then manage its sites here.</Callout>
      )}
      {profile.org_id && sites.length < max && (
        <Section icon={Plus} title="Add a site" desc="For a second hall, stage or venue with its own tablet and TV.">
          <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; try { await backend.createSite(name.trim()); setName(''); reloadSites(); } catch (x) { alert((x as Error).message); } }}>
            <input className={`${inputCls} max-w-xs`} placeholder="e.g. Expo lounge" value={name} onChange={(e) => setName(e.target.value)} />
            <Btn type="submit" kind="primary" icon={Plus}>Add site</Btn>
          </form>
        </Section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Account
export function AccountPage({ ctx }: P) {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const org = ctx.profile.org;
  return (
    <div className="space-y-6">
      <PageHeader icon={UserRound} title="Account" desc="Your login and plan." />
      <Section icon={UserRound} title="Profile">
        <Row label="Organisation"><div className="text-sm font-semibold text-slate-800">{org?.name ?? '—'}</div></Row>
        <Row label="Email"><div className="text-sm text-slate-700">{ctx.profile.email}</div></Row>
        <Row label="Plan" hint="Contact Eventegration to extend your plan or add sites.">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <Badge tone="green" icon={Check}>Active</Badge>
            {org?.plan_expires_at ? `Renews or expires on ${new Date(org.plan_expires_at).toLocaleDateString(undefined, { dateStyle: 'long' })}` : 'No expiry date'} · up to {org?.max_sites ?? '—'} sites
          </div>
        </Row>
      </Section>
      <Section icon={KeyRound} title="Security">
        <Row label="Change password" hint="At least 8 characters. Devices stay signed in.">
          <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); try { await ctx.backend.changePassword(pw); setPw(''); setMsg('Password changed.'); } catch (x) { setMsg((x as Error).message); } }}>
            <input type="password" minLength={8} required autoComplete="new-password" className={`${inputCls} max-w-xs`} placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <Btn type="submit" icon={Check}>Update</Btn>
          </form>
          {msg && <div className="mt-2 text-sm text-slate-600">{msg}</div>}
        </Row>
        <Row label="Sign out" hint="Signs out this browser only."><Btn kind="danger" icon={LogOut} onClick={async () => { await ctx.backend.signOut(); location.href = '/admin'; }}>Sign out</Btn></Row>
      </Section>
    </div>
  );
}
