import { useCallback, useEffect, useState } from 'react';
import type { Backend, LinkStatus } from '../lib/backend';
import type { FormField, Review, SiteSettings } from '../lib/types';

/** Settings + fields for a site, kept live from the dashboard. */
export function useSite(backend: Backend, siteId: string, opts: { onReview?: (r: Review) => void; onReconnect?: () => void; onSettingsChanged?: () => void } = {}) {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [fields, setFields] = useState<FormField[]>([]);
  const [status, setStatus] = useState<LinkStatus>('polling');
  const { onReview, onReconnect, onSettingsChanged } = opts;

  const reload = useCallback(async () => {
    try {
      const [s, f] = await Promise.all([backend.loadSettings(siteId), backend.loadFields(siteId)]);
      setSettings(s);
      setFields(f);
    } catch (e) { console.warn('settings load failed', e); }
  }, [backend, siteId]);

  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    let prev: LinkStatus | null = null;
    const off = backend.subscribe(siteId, {
      onReview: (r) => onReview?.(r),
      onSettings: () => { reload(); onSettingsChanged?.(); },
      onStatus: (s) => {
        setStatus(s);
        if (s === 'live' && prev && prev !== 'live') { reload(); onReconnect?.(); }
        prev = s;
      },
    });
    const goOffline = () => setStatus('offline');
    const goOnline = () => { setStatus('polling'); reload(); onReconnect?.(); };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => { off(); window.removeEventListener('offline', goOffline); window.removeEventListener('online', goOnline); };
  }, [backend, siteId, reload, onReview, onReconnect, onSettingsChanged]);

  return { settings, fields, status, reload };
}
