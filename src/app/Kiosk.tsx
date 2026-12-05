import { ArrowUp } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KioskScene, type KioskPhase } from '../scenes/KioskScene';
import { drawKioskPaper, fontsReady, newCanvas, setPaperFont } from '../scenes/drawPaper';
import { paperFont } from '../lib/fonts';
import { isContactField } from '../lib/defaults';
import { flushQueue, goFullscreen, keepAwake, submitOrQueue, throwOrQueue } from '../lib/device';
import { unlockAudio } from '../lib/sound';
import type { Answers, FormField, SiteSettings } from '../lib/types';
import { EMAIL_RE, PHONE_RE, randomPastel } from '../lib/util';
import ExitMenu from './ExitMenu';
import Gate, { Splash, type GateCtx } from './Gate';
import { useSite } from './useSite';

export default function KioskPage() {
  return <Gate role="kiosk">{(ctx) => <Kiosk {...ctx} />}</Gate>;
}

const IDLE_RESET_MS = 90_000;

function Kiosk({ backend, device, preview, recheck }: GateCtx) {
  const { settings, fields } = useSite(backend, device.siteId, { onSettingsChanged: recheck });

  // Heartbeat (also keeps a free Supabase project awake) and the offline queue.
  useEffect(() => {
    if (preview) return;
    const beat = () => { if (device.deviceId) backend.heartbeat(device.deviceId).catch(() => {}); };
    const flush = () => flushQueue(backend);
    beat(); flush();
    const t1 = setInterval(beat, 5 * 60_000);
    const t2 = setInterval(flush, 30_000);
    window.addEventListener('online', flush);
    const release = keepAwake();
    return () => { clearInterval(t1); clearInterval(t2); window.removeEventListener('online', flush); release(); };
  }, [backend, device.deviceId, preview]);

  if (!settings) return <Splash text="Loading…" />;
  setPaperFont(settings.form_font);
  return <Stage key={`${settings.quality}-${settings.form_font}`} settings={settings} fields={fields} ctx={{ backend, device, preview }} />;
}

function Stage({ settings, fields, ctx }: { settings: SiteSettings; fields: FormField[]; ctx: Pick<GateCtx, 'backend' | 'device' | 'preview'> }) {
  const { backend, device, preview } = ctx;
  const host = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const scene = useRef<KioskScene | null>(null);
  const [rect, setRect] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [phase, setPhase] = useState<KioskPhase>('entering');
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [weak, setWeak] = useState(0);
  const [toast, setToast] = useState(0);
  const [shift, setShift] = useState(0);
  const color = useRef('#fdf6e3');
  const handle = useRef<Promise<{ id?: string; localId?: string }> | null>(null);
  const lastActivity = useRef(Date.now());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const pickColor = useCallback(() => {
    const s = settingsRef.current;
    color.current = s.paper_color_mode === 'random' ? randomPastel() : s.paper_color;
    return color.current;
  }, []);

  const resetForm = () => { setAnswers({}); setErrors({}); setConsent(false); setShift(0); };

  // Mount the 3D scene.
  useEffect(() => {
    const s = new KioskScene(host.current!, settings.quality, {
      onRect: setRect,
      onPhase: setPhase,
      onWeakFlick: () => setWeak((n) => n + 1),
      onThrown: () => {
        const h = handle.current;
        handle.current = null;
        if (h && !preview) h.then((x) => throwOrQueue(backend, x));
        setToast((n) => n + 1);
        resetForm();
        setTimeout(() => s.enterSheet(pickColor()), 450);
      },
    });
    scene.current = s;
    s.enterSheet(pickColor());
    return () => { s.dispose(); scene.current = null; };
  }, [backend, preview, pickColor, settings.quality]);

  // A colour change in the dashboard shows up on the next blank sheet.
  useEffect(() => {
    if (phase === 'sheet' && settings.paper_color_mode === 'fixed' && color.current !== settings.paper_color) {
      color.current = settings.paper_color;
      scene.current?.setBlank(color.current);
    }
  }, [settings.paper_color, settings.paper_color_mode, phase]);

  // Clear a half-filled form after 90 s without a touch.
  useEffect(() => {
    const t = setInterval(() => {
      const dirty = Object.values(answers).some((v) => v !== '' && v !== undefined) || consent;
      if (phase === 'sheet' && dirty && Date.now() - lastActivity.current > IDLE_RESET_MS) {
        (document.activeElement as HTMLElement | null)?.blur?.();
        resetForm();
      }
    }, 5000);
    return () => clearInterval(t);
  }, [answers, consent, phase]);

  // Keep the focused field above the on-screen keyboard by sliding the whole stage up.
  // Slides the stage up only while the on-screen keyboard is open and covers the focused field.
  // The keyboard's height comes from the visual viewport, so closing it (even with the field
  // still focused, as Android does) puts the form straight back.
  const adjustForKeyboard = useCallback(() => {
    const vv = window.visualViewport;
    const keyboard = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    const el = document.activeElement as HTMLElement | null;
    const inForm = !!el && !!formRef.current?.contains(el) && el.tagName !== 'BUTTON';
    if (keyboard < 80 || !inForm) {
      setShift(0);
      if (keyboard < 80 && (window.scrollY || document.documentElement.scrollTop)) window.scrollTo(0, 0);
      return;
    }
    const r = el!.getBoundingClientRect();
    setShift((cur) => {
      const bottom = r.bottom + cur; // where the field would be without the current shift
      return Math.max(0, Math.round(bottom - (vv!.height - 24)));
    });
  }, []);
  useEffect(() => {
    const vv = window.visualViewport;
    vv?.addEventListener('resize', adjustForKeyboard);
    vv?.addEventListener('scroll', adjustForKeyboard);
    return () => { vv?.removeEventListener('resize', adjustForKeyboard); vv?.removeEventListener('scroll', adjustForKeyboard); };
  }, [adjustForKeyboard]);

  const set = (k: string, v: string | number) => { setAnswers((a) => ({ ...a, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  const hasContact = fields.some(isContactField);

  // Shrink the writing until the whole form, Send button included, fits on the paper: no scrolling.
  const [fit, setFit] = useState(1);
  const baseU = (rect.width / 100) * 0.8;
  const fitForm = useCallback(() => {
    const el = formRef.current;
    if (!el || !rect.height) return;
    let f = 1;
    el.style.setProperty('--u', `${baseU}px`);
    for (let i = 0; i < 12 && el.scrollHeight > el.clientHeight + 1 && f > 0.5; i++) {
      f *= Math.max(0.9, Math.min(0.98, el.clientHeight / el.scrollHeight));
      el.style.setProperty('--u', `${baseU * f}px`);
    }
    el.scrollTop = 0;
    setFit(f);
  }, [baseU, rect.height]);
  useLayoutEffect(fitForm, [fitForm, fields, settings.heading, settings.subheading, settings.form_font, hasContact, errors, consent]);
  useEffect(() => { document.fonts?.ready.then(fitForm); }, [fitForm, settings.form_font]);
  const contactGiven = fields.some((f) => isContactField(f) && String(answers[f.key] ?? '').trim());

  const validate = () => {
    const e: Record<string, string> = {};
    for (const f of fields) {
      const v = answers[f.key];
      const s = String(v ?? '').trim();
      const empty = f.type === 'rating' ? !Number(v) : !s;
      if (f.required && empty) e[f.key] = f.type === 'rating' ? 'Tap a star' : 'Please fill this in';
      else if (!empty && f.type === 'phone' && !PHONE_RE.test(s)) e[f.key] = 'That number looks wrong';
      else if (!empty && f.type === 'email' && !EMAIL_RE.test(s)) e[f.key] = 'That email looks wrong';
    }
    if (contactGiven && !consent) e.__consent = 'Please tick this to share your contact details';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const send = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (phase !== 'sheet' || !validate()) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    setShift(0);
    const clean: Answers = {};
    for (const f of fields) {
      const v = answers[f.key];
      if (v === undefined || v === '') continue;
      clean[f.key] = f.type === 'rating' ? Number(v) : String(v).trim().slice(0, 1000);
    }
    if (contactGiven) clean.__consent = 'yes';
    // Save first, so the review exists even if the guest walks away now.
    handle.current = preview ? Promise.resolve({}) : submitOrQueue(backend, device.siteId, device.deviceId, clean, color.current);
    await fontsReady();
    const c = newCanvas(1024);
    drawKioskPaper(c, color.current, settings.heading, fields, clean);
    await scene.current?.crumple(c);
  };

  const onAnyTouch = () => {
    lastActivity.current = Date.now();
    scene.current?.touched();
    unlockAudio();
    if (!preview) goFullscreen();
  };

  const bg = settings.tablet_bg_mode === 'image' && settings.tablet_wallpaper_url ? { backgroundImage: `url("${settings.tablet_wallpaper_url}")` } : undefined;
  const showForm = phase === 'sheet';

  return (
    <div className="screen" style={bg} onPointerDownCapture={onAnyTouch} onKeyDownCapture={() => { lastActivity.current = Date.now(); }}>
      <div className="absolute inset-0 transition-transform duration-300" style={{ transform: `translateY(${-shift}px)` }}>
        <div ref={host} className="absolute inset-0" />
        <form
          ref={formRef}
          onSubmit={send}
          noValidate
          onFocus={() => { setTimeout(adjustForKeyboard, 50); setTimeout(adjustForKeyboard, 400); }}
          onBlur={() => setTimeout(adjustForKeyboard, 100)}
          className="sheet-form"
          style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height, ['--u' as string]: `${baseU * fit}px`, ['--font-hand' as string]: paperFont(settings.form_font).family, ['--hs' as string]: paperFont(settings.form_font).scale, opacity: showForm ? 1 : 0, pointerEvents: showForm ? 'auto' : 'none' }}
        >
          <h1>{settings.heading}</h1>
          {settings.subheading && <div className="sub">{settings.subheading}</div>}
          {fields.map((f) => <Field key={f.id} f={f} value={answers[f.key]} error={errors[f.key]} onChange={(v) => set(f.key, v)} />)}
          {hasContact && (
            <>
              <label className="consent">
                <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setErrors((x) => ({ ...x, __consent: '' })); }} />
                <span>I agree that this business may store my contact details to follow up on my feedback. They are never shown on the screen.</span>
              </label>
              {errors.__consent && <div className="err" style={{ marginTop: 'calc(var(--u) * -2)', marginBottom: 'calc(var(--u) * 2)' }}>{errors.__consent}</div>}
            </>
          )}
          <button type="submit" className="send">Send</button>
        </form>
      </div>

      <div className="hint" style={{ bottom: '6%', opacity: phase === 'ball' ? 1 : 0, transform: `scale(${weak % 2 ? 1.08 : 1})` }} key={`hint-${weak}`}>
        <ArrowUp className="arrow" strokeWidth={3} />
        {weak > 0 ? 'Flick it up!' : 'Now flick it up!'}
      </div>
      {toast > 0 && <div className="toast" key={toast}>{settings.thank_you_text}</div>}
      {!preview && <ExitMenu backend={backend} device={device} pin={settings.exit_pin || '1234'} />}
    </div>
  );
}

function Field({ f, value, error, onChange }: { f: FormField; value: string | number | undefined; error?: string; onChange: (v: string | number) => void }) {
  const label = <span className="lbl">{f.label}{f.required && <b> *</b>}</span>;
  const v = value ?? '';
  let input: React.ReactNode;
  switch (f.type) {
    case 'textarea':
      input = <textarea rows={2} maxLength={1000} value={v} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'rating':
      input = (
        <div className="stars" role="radiogroup" aria-label={f.label}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={Number(v) >= n ? 'on' : ''} onClick={() => onChange(n)}><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" /></svg></button>
          ))}
        </div>
      );
      return <div className="f" style={{ marginBottom: 'calc(var(--u) * 3.2)' }}>{label}{input}{error && <div className="err">{error}</div>}</div>;
    case 'select':
      input = (
        <select value={v} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
      break;
    default:
      input = (
        <input
          type={f.type === 'phone' ? 'tel' : f.type === 'email' ? 'email' : 'text'}
          inputMode={f.type === 'phone' ? 'tel' : f.type === 'email' ? 'email' : 'text'}
          autoComplete="off"
          autoCapitalize={f.type === 'text' ? 'words' : 'off'}
          maxLength={f.type === 'text' ? 80 : 120}
          enterKeyHint="next"
          value={v}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
  return <label className="f">{label}{input}{error && <div className="err">{error}</div>}</label>;
}
