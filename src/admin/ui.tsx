import type { ReactNode } from 'react';

export const inputCls = 'w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-white/30';

export function Section({ title, desc, children, right }: { title: string; desc?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[.03] p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {desc && <p className="mt-1 text-sm text-white/50">{desc}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 border-t border-white/5 py-4 first:border-0 first:pt-0 sm:grid-cols-[220px_1fr] sm:gap-6">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-white/40">{hint}</div>}
      </div>
      <div>{children}</div>
    </div>
  );
}

export function Btn({ children, onClick, kind = 'default', disabled, type = 'button', small }: { children: ReactNode; onClick?: () => void; kind?: 'default' | 'primary' | 'danger' | 'ghost'; disabled?: boolean; type?: 'button' | 'submit'; small?: boolean }) {
  const k = {
    default: 'bg-white/10 hover:bg-white/15 text-white',
    primary: 'bg-white text-black hover:bg-white/90',
    danger: 'bg-red-500/15 text-red-300 hover:bg-red-500/25',
    ghost: 'text-white/60 hover:text-white hover:bg-white/5',
  }[kind];
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={`${k} ${small ? 'px-2.5 py-1 text-xs' : 'px-4 py-2 text-sm'} rounded-lg font-medium transition disabled:opacity-40`}>
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-black/30 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} className={`rounded-md px-3 py-1.5 text-sm transition ${value === o.value ? 'bg-white text-black' : 'text-white/60 hover:text-white'}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => onChange(!checked)} className={`relative h-6 w-11 rounded-full transition disabled:opacity-30 ${checked ? 'bg-emerald-500' : 'bg-white/15'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}
