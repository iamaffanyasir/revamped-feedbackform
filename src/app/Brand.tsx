import { Send } from 'lucide-react';

/** App mark: a paper plane in a brand-blue tile. */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <div className="grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand to-[#1f7ae0] text-white shadow-md shadow-brand/30" style={{ width: size, height: size, borderRadius: size * 0.3 }}>
      <Send size={size * 0.5} strokeWidth={2.2} style={{ marginLeft: -size * 0.04, marginTop: size * 0.03 }} />
    </div>
  );
}

export function BrandLockup({ size = 40, sub }: { size?: number; sub?: string }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark size={size} />
      <div>
        <div className="font-hand font-bold leading-none text-slate-900" style={{ fontSize: size * 0.8 }}>Paper Toss</div>
        <div className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">{sub ?? 'by Eventegration'}</div>
      </div>
    </div>
  );
}
