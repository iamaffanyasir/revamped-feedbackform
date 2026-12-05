import { useState } from 'react';
import { Check, Copy, ExternalLink, Tablet, Tv } from 'lucide-react';
import type { Site } from '../lib/types';
import { shortUrl, typedUrl } from '../lib/shortlinks';
import { Btn } from './ui';

/** The short tablet and TV links for one site, ready to type on the device. */
export function DeviceLinks({ site, compact }: { site: Site; compact?: boolean }) {
  return (
    <div className="space-y-2">
      <LinkRow icon={Tablet} label="Tablet link" url={shortUrl('kiosk', site)} compact={compact} />
      <LinkRow icon={Tv} label="TV link" url={shortUrl('board', site)} compact={compact} />
    </div>
  );
}

function LinkRow({ icon: Icon, label, url, compact }: { icon: typeof Tablet; label: string; url: string; compact?: boolean }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pl-3 shadow-sm sm:gap-3">
      <Icon size={17} className="shrink-0 text-brand" />
      <div className="min-w-0 flex-1">
        {!compact && <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</div>}
        <code className="block break-all text-sm font-semibold leading-snug text-slate-800" title={url}>{typedUrl(url)}</code>
      </div>
      <Btn small icon={ok ? Check : Copy} onClick={() => { navigator.clipboard?.writeText(url); setOk(true); setTimeout(() => setOk(false), 1500); }}>{ok ? 'Copied' : 'Copy'}</Btn>
      <a href={url} target="_blank" rel="noreferrer" title="Open" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ExternalLink size={15} /></a>
    </div>
  );
}
