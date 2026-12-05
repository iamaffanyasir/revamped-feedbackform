import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminCtx } from './Admin';
import { Btn, Row, Section, Segmented, Toggle, inputCls } from './ui';
import { isContactField } from '../lib/defaults';
import { exportCsv, exportXlsx } from '../lib/export';
import type { Device, FieldType, FormField, Review, ReviewStatus } from '../lib/types';
import { randomPastel, resizeImage, timeAgo, uid } from '../lib/util';

type P = { ctx: AdminCtx };

// ---------------------------------------------------------------- Appearance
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
      <Section title="Live preview" desc="Exactly what the tablet and TV show. Changes appear on the real screens within a second.">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
          <Preview src={`/kiosk?preview=1&site=${site.id}`} w={800} h={1280} label="Tablet" />
          <Preview src={`/board?preview=1&site=${site.id}`} w={1920} h={1080} label="TV" />
        </div>
      </Section>
      <Section title="Tablet">
        <Row label="Background">
          <Segmented value={s.tablet_bg_mode} onChange={(v) => patch({ tablet_bg_mode: v })} options={[{ value: 'black', label: 'Black' }, { value: 'image', label: 'Wallpaper' }]} />
        </Row>
        <Row label="Tablet wallpaper" hint="Resized to 1920 px wide before upload.">
          <Wallpaper url={s.tablet_wallpaper_url} busy={busy === 'tablet'} onFile={(f) => upload('tablet', f)} onClear={() => patch({ tablet_wallpaper_url: null, tablet_bg_mode: 'black' })} />
        </Row>
        <Row label="Paper colour" hint="Random picks a light pastel for each guest; the TV shows the same colour.">
          <div className="space-y-3">
            <Segmented value={s.paper_color_mode} onChange={(v) => patch({ paper_color_mode: v })} options={[{ value: 'fixed', label: 'One colour' }, { value: 'random', label: 'Random pastel' }]} />
            {s.paper_color_mode === 'fixed' ? (
              <div className="flex items-center gap-3">
                <input type="color" value={s.paper_color} onChange={(e) => patch({ paper_color: e.target.value })} className="h-10 w-14 cursor-pointer rounded border-0 bg-transparent" />
                {['#fdf6e3', '#ffffff', '#fff3c4', '#e7f3ff', '#fde2e4', '#e2f0cb'].map((c) => (
                  <button key={c} onClick={() => patch({ paper_color: c })} className={`h-8 w-8 rounded-full border-2 ${s.paper_color === c ? 'border-white' : 'border-transparent'}`} style={{ background: c }} />
                ))}
              </div>
            ) : (
              <div className="flex gap-1.5">{palette.map((c, i) => <span key={i} className="h-7 w-7 rounded-full" style={{ background: c }} />)}</div>
            )}
          </div>
        </Row>
      </Section>
      <Section title="TV board">
        <Row label="Board wallpaper" hint="Without one, the board uses a warm dark background.">
          <Wallpaper url={s.board_wallpaper_url} busy={busy === 'board'} onFile={(f) => upload('board', f)} onClear={() => patch({ board_wallpaper_url: null })} />
        </Row>
        <Row label="3D quality" hint="Low halves the paper detail and drops the shadow, for cheap tablets and TV sticks.">
          <Segmented value={s.quality} onChange={(v) => patch({ quality: v })} options={[{ value: 'high', label: 'High' }, { value: 'low', label: 'Low' }]} />
        </Row>
      </Section>
    </div>
  );
}

function Preview({ src, w, h, label }: { src: string; w: number; h: number; label: string }) {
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
      <div className="mb-2 text-xs uppercase tracking-wider text-white/40">{label}</div>
      <div ref={setBox} className="relative overflow-hidden rounded-xl border border-white/10 bg-black" style={{ aspectRatio: `${w} / ${h}`, maxHeight: 520 }}>
        <iframe src={src} title={label} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: w, height: h, transform: `scale(${scale})` }} />
      </div>
    </div>
  );
}

function Wallpaper({ url, busy, onFile, onClear }: { url: string | null; busy: boolean; onFile: (f?: File) => void; onClear: () => void }) {
  return (
    <div className="flex items-center gap-4">
      <div className="h-20 w-32 shrink-0 rounded-lg border border-white/10 bg-black bg-cover bg-center" style={url ? { backgroundImage: `url("${url}")` } : undefined} />
      <label className="cursor-pointer rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/15">
        {busy ? 'Uploading…' : url ? 'Replace' : 'Upload'}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {url && <Btn kind="ghost" onClick={onClear}>Remove</Btn>}
    </div>
  );
}

// ---------------------------------------------------------------- Form builder
const TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Short text' }, { value: 'textarea', label: 'Long text' }, { value: 'rating', label: 'Star rating' },
  { value: 'select', label: 'Choice' }, { value: 'phone', label: 'Phone' }, { value: 'email', label: 'Email' },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'field';

export function FormPage({ ctx }: P) {
  const [list, setList] = useState<FormField[]>(ctx.fields);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [optText, setOptText] = useState<Record<string, string>>({});
  useEffect(() => { setList(ctx.fields); setDirty(false); }, [ctx.fields]);
  const existing = new Set(ctx.fields.map((f) => f.id));

  const upd = (id: string, p: Partial<FormField>) => { setList((l) => l.map((f) => (f.id === id ? { ...f, ...p } : f))); setDirty(true); };
  const move = (i: number, d: number) => { setList((l) => { const n = [...l]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; }); setDirty(true); };
  const add = () => {
    const keys = new Set(list.map((f) => f.key));
    let key = 'field', k = 1;
    while (keys.has(key)) key = `field_${++k}`;
    setList((l) => [...l, { id: uid(), site_id: ctx.site.id, key, label: 'New question', type: 'text', required: false, options: [], sort_order: l.length, show_on_board: true }]);
    setDirty(true);
  };

  const save = async () => {
    const keys = list.map((f) => f.key);
    if (new Set(keys).size !== keys.length) return alert('Two fields have the same key. Rename one.');
    setBusy(true);
    try { await ctx.saveFields(list.map((f) => (isContactField(f) ? { ...f, show_on_board: false } : f))); setDirty(false); }
    catch (e) { alert((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Section title="Form builder" desc="The questions on the paper. Phone and email are never shown on the TV." right={<div className="flex gap-2"><Btn onClick={add}>+ Add field</Btn><Btn kind="primary" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save form'}</Btn></div>}>
      <div className="space-y-3">
        {list.map((f, i) => (
          <div key={f.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="grid gap-3 md:grid-cols-[1fr_160px_auto]">
              <input className={inputCls} value={f.label} placeholder="Label" onChange={(e) => upd(f.id, existing.has(f.id) ? { label: e.target.value } : { label: e.target.value, key: slug(e.target.value) })} />
              <select className={inputCls} value={f.type} onChange={(e) => { const type = e.target.value as FieldType; upd(f.id, { type, show_on_board: isContactField({ type }) ? false : f.show_on_board }); }}>
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <div className="flex items-center gap-1">
                <Btn small kind="ghost" disabled={i === 0} onClick={() => move(i, -1)}>↑</Btn>
                <Btn small kind="ghost" disabled={i === list.length - 1} onClick={() => move(i, 1)}>↓</Btn>
                <Btn small kind="danger" onClick={() => { setList((l) => l.filter((x) => x.id !== f.id)); setDirty(true); }}>Delete</Btn>
              </div>
            </div>
            {f.type === 'select' && (
              <input className={`${inputCls} mt-3`} placeholder="Choices, separated by commas" value={optText[f.id] ?? f.options.join(', ')}
                onChange={(e) => { setOptText((o) => ({ ...o, [f.id]: e.target.value })); upd(f.id, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }); }} />
            )}
            <div className="mt-3 flex flex-wrap items-center gap-6 text-sm text-white/70">
              <label className="flex items-center gap-2"><Toggle checked={f.required} onChange={(v) => upd(f.id, { required: v })} /> Required</label>
              <label className="flex items-center gap-2"><Toggle checked={f.show_on_board && !isContactField(f)} disabled={isContactField(f)} onChange={(v) => upd(f.id, { show_on_board: v })} /> Show on TV</label>
              <span className="font-mono text-xs text-white/30">key: {f.key}</span>
            </div>
          </div>
        ))}
        {list.length === 0 && <div className="text-sm text-white/40">No fields. Add at least one.</div>}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- Text
export function TextPage({ ctx }: P) {
  const { settings: s, patch } = ctx;
  return (
    <Section title="Text" desc="Saved as you type.">
      <Row label="Heading" hint="Top of the paper"><input className={inputCls} value={s.heading} maxLength={60} onChange={(e) => patch({ heading: e.target.value })} /></Row>
      <Row label="Subheading"><input className={inputCls} value={s.subheading} maxLength={80} onChange={(e) => patch({ subheading: e.target.value })} /></Row>
      <Row label="Board title" hint="Across the top of the TV"><input className={inputCls} value={s.board_title} maxLength={60} onChange={(e) => patch({ board_title: e.target.value })} /></Row>
      <Row label="Thank-you text" hint="Shown on the tablet after a throw"><input className={inputCls} value={s.thank_you_text} maxLength={40} onChange={(e) => patch({ thank_you_text: e.target.value })} /></Row>
    </Section>
  );
}

// ---------------------------------------------------------------- Board
export function BoardPage({ ctx }: P) {
  const { settings: s, patch } = ctx;
  return (
    <Section title="Board">
      <Row label="Reviews on the board" hint="The oldest one leaves when a new one arrives.">
        <div className="flex items-center gap-4">
          <input type="range" min={6} max={20} value={s.board_count} onChange={(e) => patch({ board_count: Number(e.target.value) })} className="w-64" />
          <span className="w-8 text-lg font-semibold">{s.board_count}</span>
        </div>
      </Row>
      <Row label="Layout">
        <Segmented value={s.board_layout} onChange={(v) => patch({ board_layout: v })} options={[{ value: 'scatter', label: 'Cork-board scatter' }, { value: 'grid', label: 'Neat grid' }]} />
      </Row>
      <Row label="Moderation" hint="Manual: a review only reaches the TV after you approve it under Reviews.">
        <Segmented value={s.moderation} onChange={(v) => patch({ moderation: v })} options={[{ value: 'auto', label: 'Automatic' }, { value: 'manual', label: 'Approve first' }]} />
      </Row>
      <Row label="Staff PIN" hint="Five quick taps in the top-left corner of the tablet or TV, then this PIN, opens the device menu.">
        <input className={`${inputCls} w-32 font-mono`} inputMode="numeric" value={s.exit_pin} maxLength={8} onChange={(e) => patch({ exit_pin: e.target.value.replace(/\D/g, '') })} />
      </Row>
    </Section>
  );
}

// ---------------------------------------------------------------- Reviews
const STATUS_STYLE: Record<ReviewStatus, string> = {
  submitted: 'bg-white/10 text-white/60', thrown: 'bg-sky-500/15 text-sky-300', approved: 'bg-emerald-500/15 text-emerald-300', hidden: 'bg-red-500/15 text-red-300',
};

export function ReviewsPage({ ctx }: P) {
  const { backend, site, fields, settings } = ctx;
  const [rows, setRows] = useState<Review[] | null>(null);
  const [q, setQ] = useState({ search: '', from: '', to: '', status: 'all' as ReviewStatus | 'all' });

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

  return (
    <Section title="Reviews" desc={settings.moderation === 'manual' ? 'Approval is on: approve a review to send it to the TV.' : 'Reviews go to the TV as soon as they are thrown. Hide one to take it down.'}>
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
        <input className={inputCls} placeholder="Search…" value={q.search} onChange={(e) => setQ({ ...q, search: e.target.value })} />
        <input type="date" className={inputCls} value={q.from} onChange={(e) => setQ({ ...q, from: e.target.value })} />
        <input type="date" className={inputCls} value={q.to} onChange={(e) => setQ({ ...q, to: e.target.value })} />
        <select className={inputCls} value={q.status} onChange={(e) => setQ({ ...q, status: e.target.value as ReviewStatus | 'all' })}>
          {['all', 'submitted', 'thrown', 'approved', 'hidden'].map((s) => <option key={s} value={s}>{s === 'all' ? 'All statuses' : s}</option>)}
        </select>
      </div>
      {!rows ? <div className="text-white/40">Loading…</div> : rows.length === 0 ? <div className="text-white/40">No reviews match.</div> : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="flex gap-4 rounded-xl border border-white/10 bg-black/20 p-4">
              <span className="mt-1 h-10 w-8 shrink-0 rounded" style={{ background: r.paper_color }} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/40">
                  <span className={`rounded-full px-2 py-0.5 ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                  {new Date(r.created_at).toLocaleString()}
                </div>
                <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[140px_1fr]">
                  {Object.entries(r.answers).filter(([k]) => !k.startsWith('__')).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-white/40">{labelOf(k)}</dt>
                      <dd className="break-words">{fields.find((f) => f.key === k)?.type === 'rating' ? '★'.repeat(Number(v)) + '☆'.repeat(5 - Number(v)) : String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="flex shrink-0 flex-col gap-1.5">
                {r.status !== 'approved' && r.status !== 'submitted' && <Btn small onClick={() => act(r, 'approved')}>{r.status === 'hidden' ? 'Unhide' : 'Approve'}</Btn>}
                {r.status !== 'hidden' && <Btn small onClick={() => act(r, 'hidden')}>Hide</Btn>}
                <Btn small kind="danger" onClick={() => act(r, 'delete')}>Delete</Btn>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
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
    <Section title="Export" desc="Every field becomes a column. Includes contact details, so handle the file with care.">
      <Row label="Date range">
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" className={`${inputCls} w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-white/40">to</span>
          <input type="date" className={`${inputCls} w-auto`} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </Row>
      <Row label="Download">
        <div className="flex gap-2"><Btn kind="primary" disabled={busy} onClick={() => run('xlsx')}>Excel (.xlsx)</Btn><Btn disabled={busy} onClick={() => run('csv')}>CSV</Btn></div>
      </Row>
    </Section>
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
    <Section title="Sites & devices" desc={`A site is one tablet + TV pair. Your plan allows ${Number.isFinite(max) ? max : 'unlimited'} site${max === 1 ? '' : 's'}.`}>
      <div className="space-y-3">
        {sites.map((s) => (
          <div key={s.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
            <input className={`${inputCls} max-w-sm font-medium`} defaultValue={s.name} onBlur={async (e) => { if (e.target.value.trim() && e.target.value !== s.name) { await backend.renameSite(s.id, e.target.value.trim()); reloadSites(); } }} />
            <div className="mt-3 space-y-1 text-sm">
              {(devices[s.id] ?? []).length === 0 && <div className="text-white/40">No devices yet. Open /kiosk on the tablet and /board on the TV, sign in and pick this site.</div>}
              {(devices[s.id] ?? []).map((d) => {
                const fresh = d.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < 11 * 60_000;
                return (
                  <div key={d.id} className="flex items-center gap-3">
                    <span className={`h-2 w-2 rounded-full ${fresh ? 'bg-emerald-400' : 'bg-white/20'}`} />
                    <span className="w-14 text-white/40">{d.role}</span>
                    <span>{d.name}</span>
                    <span className="text-white/40">last seen {timeAgo(d.last_seen_at)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {!profile.org_id && (
        <div className="mt-4 rounded-lg bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          You're signed in as the super-admin, which has no organisation of its own. Create a client under <a href="/super" className="underline">Super-admin</a> first; you can then manage its sites here.
        </div>
      )}
      {profile.org_id && sites.length < max && (
        <form className="mt-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; try { await backend.createSite(name.trim()); setName(''); reloadSites(); } catch (x) { alert((x as Error).message); } }}>
          <input className={`${inputCls} max-w-xs`} placeholder="New site name, e.g. Rooftop" value={name} onChange={(e) => setName(e.target.value)} />
          <Btn type="submit">Add site</Btn>
        </form>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- Account
export function AccountPage({ ctx }: P) {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  return (
    <Section title="Account" desc={ctx.profile.email ?? ''}>
      <Row label="Change password">
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); try { await ctx.backend.changePassword(pw); setPw(''); setMsg('Password changed.'); } catch (x) { setMsg((x as Error).message); } }}>
          <input type="password" minLength={8} required autoComplete="new-password" className={`${inputCls} max-w-xs`} placeholder="New password (8+ characters)" value={pw} onChange={(e) => setPw(e.target.value)} />
          <Btn type="submit">Save</Btn>
        </form>
        {msg && <div className="mt-2 text-sm text-white/60">{msg}</div>}
      </Row>
      <Row label="Plan">
        <div className="text-sm text-white/70">{ctx.profile.org?.plan_expires_at ? `Renews / expires ${new Date(ctx.profile.org.plan_expires_at).toLocaleDateString()}` : 'No expiry date'}</div>
      </Row>
      <Row label="Sign out"><Btn kind="danger" onClick={async () => { await ctx.backend.signOut(); location.href = '/admin'; }}>Sign out</Btn></Row>
    </Section>
  );
}
