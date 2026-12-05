import { useCallback, useEffect, useRef } from 'react';
import { BoardScene } from '../scenes/BoardScene';
import { drawBoardPaper, fontsReady, newCanvas, setPaperFont } from '../scenes/drawPaper';
import { goFullscreen, keepAwake } from '../lib/device';
import type { FormField, Review, SiteSettings } from '../lib/types';
import type { LinkStatus } from '../lib/backend';
import ExitMenu from './ExitMenu';
import Gate, { Splash, type GateCtx } from './Gate';
import { useSite } from './useSite';

export default function BoardPage() {
  return <Gate role="board">{(ctx) => <Board {...ctx} />}</Gate>;
}

const POLL_MS = 10_000;

function Board({ backend, device, preview, recheck }: GateCtx) {
  const sceneRef = useRef<BoardScene | null>(null);
  const settingsRef = useRef<SiteSettings | null>(null);
  const fieldsRef = useRef<FormField[]>([]);
  const shown = useRef(new Map<string, Review>()); // reviews on the board
  const seen = useRef(new Set<string>()); // everything already caught or queued
  const queue = useRef<Review[]>([]);
  const running = useRef(false);

  const canvasFor = (r: Review) => {
    const q = settingsRef.current?.quality ?? 'high';
    const c = newCanvas(q === 'high' ? 640 : 448);
    drawBoardPaper(c, r, fieldsRef.current);
    return c;
  };

  const belongs = (r: Review) => {
    const m = settingsRef.current?.moderation ?? 'auto';
    return m === 'manual' ? r.status === 'approved' : r.status === 'thrown' || r.status === 'approved';
  };

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      await fontsReady();
      while (queue.current.length && sceneRef.current) {
        const r = queue.current.shift()!;
        if (shown.current.has(r.id)) continue;
        await sceneRef.current.catchReview(r.id, canvasFor(r));
        shown.current.set(r.id, r);
        // Keep the map in step with what the scene still shows.
        const ids = new Set(sceneRef.current.ids());
        for (const id of [...shown.current.keys()]) if (!ids.has(id)) shown.current.delete(id);
      }
    } finally { running.current = false; }
  }, []);

  const enqueue = useCallback((r: Review) => {
    if (seen.current.has(r.id) || shown.current.has(r.id)) return;
    seen.current.add(r.id);
    queue.current.push(r);
    pump();
  }, [pump]);

  /** Full resync without animation: start-up, settings change, reconnect. */
  const resync = useCallback(async (animateNew: boolean) => {
    const s = settingsRef.current, scene = sceneRef.current;
    if (!s || !scene) return;
    try {
      const list = await backend.boardReviews(device.siteId, s.moderation, s.board_count);
      await fontsReady();
      if (!animateNew || shown.current.size === 0) {
        if (scene.isBusy || running.current) return;
        scene.setCards(list.map((r) => ({ id: r.id, canvas: canvasFor(r) })));
        shown.current = new Map(list.map((r) => [r.id, r]));
        list.forEach((r) => seen.current.add(r.id));
        return;
      }
      // Polling: catch anything we missed, oldest first, and drop cards that were hidden.
      const newestShown = Math.max(...[...shown.current.values()].map((r) => +new Date(r.thrown_at ?? r.created_at)));
      const fresh = list.filter((r) => !seen.current.has(r.id) && +new Date(r.thrown_at ?? r.created_at) > newestShown - 60_000).reverse();
      fresh.forEach(enqueue);
      const ids = new Set(list.map((r) => r.id));
      const oldestInList = list.length ? Math.min(...list.map((r) => +new Date(r.thrown_at ?? r.created_at))) : Infinity;
      for (const [id, r] of shown.current) {
        const t = +new Date(r.thrown_at ?? r.created_at);
        if (!ids.has(id) && (list.length < s.board_count || t >= oldestInList) && !scene.isBusy) {
          scene.remove(id);
          shown.current.delete(id);
        }
      }
    } catch (e) { console.warn('board sync failed', e); }
  }, [backend, device.siteId, enqueue]);

  const onReview = useCallback((r: Review) => {
    if (belongs(r)) enqueue(r);
    else if (shown.current.has(r.id) && !sceneRef.current?.isBusy) { sceneRef.current?.remove(r.id); shown.current.delete(r.id); }
  }, [enqueue]);

  const onReconnect = useCallback(() => resync(true), [resync]);
  const { settings, fields, status } = useSite(backend, device.siteId, { onReview, onReconnect, onSettingsChanged: recheck });
  settingsRef.current = settings;
  if (settings) setPaperFont(settings.form_font);
  fieldsRef.current = fields;

  // Heartbeat, polling safety net and screen wake.
  useEffect(() => {
    if (preview) return;
    const beat = () => { if (device.deviceId) backend.heartbeat(device.deviceId).catch(() => {}); };
    beat();
    const t = setInterval(beat, 5 * 60_000);
    const release = keepAwake();
    return () => { clearInterval(t); release(); };
  }, [backend, device.deviceId, preview]);

  useEffect(() => {
    const t = setInterval(() => resync(true), POLL_MS);
    return () => clearInterval(t);
  }, [resync]);

  if (!settings) return <Splash text="Loading…" />;
  return (
    <BoardStage key={`${settings.quality}-${settings.form_font}`} settings={settings} fields={fields} status={status} sceneRef={sceneRef} onReady={() => resync(false)}>
      {!preview && <ExitMenu backend={backend} device={device} pin={settings.exit_pin || '1234'} extra={status} />}
    </BoardStage>
  );
}

function BoardStage({ settings, fields, status, sceneRef, onReady, children }: {
  settings: SiteSettings; fields: FormField[]; status: LinkStatus; sceneRef: React.RefObject<BoardScene | null>; onReady: () => void; children?: React.ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    const s = new BoardScene(host.current!, { quality: settings.quality, count: settings.board_count, layout: settings.board_layout, titleSpace: 0.16 });
    sceneRef.current = s;
    onReady();
    return () => { s.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.quality]);

  // Board size, layout, moderation or what is shown changed: redraw everything.
  const fieldSig = JSON.stringify(fields.map((f) => [f.key, f.type, f.show_on_board]));
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    sceneRef.current?.setOptions({ count: settings.board_count, layout: settings.board_layout });
    onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.board_count, settings.board_layout, settings.moderation, fieldSig]);

  const bg = settings.board_wallpaper_url ? { backgroundImage: `url("${settings.board_wallpaper_url}")` } : { background: 'radial-gradient(ellipse at 50% 30%, #3a2f25 0%, #1d1712 70%)' };
  const dot = status === 'live' ? 'bg-emerald-400' : status === 'polling' ? 'bg-amber-400' : 'bg-red-500';

  return (
    <div className="screen" style={bg} onPointerDown={() => goFullscreen()}>
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-0 top-[3.5vh] text-center font-hand text-[7vh] font-bold leading-none text-white" style={{ textShadow: '0 3px 24px rgba(0,0,0,.55)' }}>
        {settings.board_title}
      </div>
      <div className={`absolute right-4 top-4 h-3 w-3 rounded-full ${dot} shadow-[0_0_10px_currentColor]`} title={status} />
      {children}
    </div>
  );
}
