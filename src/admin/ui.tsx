import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Info, Lightbulb, TriangleAlert } from 'lucide-react';

export const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10';

/** Page title block used at the top of every dashboard page. */
export function PageHeader({ icon: Icon, title, desc, right }: { icon: LucideIcon; title: string; desc?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand sm:h-12 sm:w-12"><Icon size={22} strokeWidth={2} /></div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
          {desc && <p className="mt-1 max-w-2xl text-sm text-slate-500">{desc}</p>}
        </div>
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Section({ title, desc, children, right, icon: Icon }: { title: string; desc?: ReactNode; children: ReactNode; right?: ReactNode; icon?: LucideIcon }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,.04)] sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex items-start gap-3">
          {Icon && <Icon size={20} className="mt-0.5 shrink-0 text-brand" />}
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {desc && <p className="mt-1 text-sm text-slate-500">{desc}</p>}
          </div>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 border-t border-slate-100 py-5 first:border-0 first:pt-0 last:pb-0 sm:grid-cols-[240px_1fr] sm:gap-8">
      <div>
        <div className="text-sm font-medium text-slate-800">{label}</div>
        {hint && <div className="mt-1 text-xs leading-relaxed text-slate-500">{hint}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

type BtnKind = 'default' | 'primary' | 'danger' | 'ghost';
export function Btn({ children, onClick, kind = 'default', disabled, type = 'button', small, icon: Icon, title }: {
  children?: ReactNode; onClick?: () => void; kind?: BtnKind; disabled?: boolean; type?: 'button' | 'submit'; small?: boolean; icon?: LucideIcon; title?: string;
}) {
  const k = {
    default: 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50',
    primary: 'bg-brand text-white shadow-sm shadow-brand/30 hover:bg-brand-dark',
    danger: 'border border-red-200 bg-white text-red-600 hover:bg-red-50',
    ghost: 'text-slate-500 hover:bg-slate-100 hover:text-slate-900',
  }[kind];
  return (
    <button type={type} title={title} aria-label={title} disabled={disabled} onClick={onClick}
      className={`${k} ${small ? 'gap-1.5 px-2.5 py-1.5 text-xs' : 'gap-2 px-4 py-2.5 text-sm'} inline-flex items-center justify-center rounded-xl font-medium transition disabled:pointer-events-none disabled:opacity-40`}>
      {Icon && <Icon size={small ? 14 : 16} strokeWidth={2.2} />}
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; icon?: LucideIcon }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
          {o.icon && <o.icon size={15} />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40 ${checked ? 'bg-brand' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

const TONES = {
  info: { icon: Info, cls: 'border-sky-200 bg-sky-50 text-sky-900', ic: 'text-sky-600' },
  tip: { icon: Lightbulb, cls: 'border-amber-200 bg-amber-50 text-amber-900', ic: 'text-amber-600' },
  warn: { icon: TriangleAlert, cls: 'border-orange-200 bg-orange-50 text-orange-900', ic: 'text-orange-600' },
};
export function Callout({ tone = 'info', title, children }: { tone?: keyof typeof TONES; title?: string; children: ReactNode }) {
  const t = TONES[tone];
  return (
    <div className={`flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed ${t.cls}`}>
      <t.icon size={18} className={`mt-0.5 shrink-0 ${t.ic}`} />
      <div>{title && <div className="font-semibold">{title}</div>}{children}</div>
    </div>
  );
}

export function Badge({ children, tone = 'slate', icon: Icon }: { children: ReactNode; tone?: 'slate' | 'blue' | 'green' | 'red' | 'amber'; icon?: LucideIcon }) {
  const c = { slate: 'bg-slate-100 text-slate-600', blue: 'bg-sky-100 text-sky-700', green: 'bg-emerald-100 text-emerald-700', red: 'bg-red-100 text-red-700', amber: 'bg-amber-100 text-amber-800' }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${c}`}>{Icon && <Icon size={12} strokeWidth={2.5} />}{children}</span>;
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-400 shadow-sm"><Icon size={22} /></div>
      <div className="mt-3 font-semibold text-slate-800">{title}</div>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  );
}

/** Five stars drawn as icons (no text glyphs). */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} width={size} height={size} viewBox="0 0 24 24" className={n <= value ? 'text-amber-400' : 'text-slate-200'} fill="currentColor">
          <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}
