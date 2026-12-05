// Draws what is written on a sheet into a canvas, used as the paper's texture
// on the tablet (after Send) and on the TV board.
import { boardFields, isContactField } from '../lib/defaults';
import type { FormField, Review } from '../lib/types';
import { paperFont, type PaperFont } from '../lib/fonts';

export const HAND = "'Caveat', 'Segoe Print', 'Bradley Hand', cursive";
export const SANS = "'Inter Variable', 'Inter', system-ui, sans-serif";

/** The font the paper is written in (set from the site's settings). */
let font: PaperFont = paperFont('caveat');
export function setPaperFont(id?: string | null) { font = paperFont(id); }
const hand = (weight: 'regular' | 'bold', px: number) => `${font[weight]} ${px * font.scale}px ${font.family}`;

const loaded = new Map<string, Promise<unknown>>();
export function fontsReady() {
  const f = font;
  if (!loaded.has(f.id)) {
    loaded.set(f.id, Promise.all([
      document.fonts.load(`${f.bold} 40px '${f.load}'`),
      document.fonts.load(`${f.regular} 40px '${f.load}'`),
      document.fonts.load(`600 20px 'Inter Variable'`),
    ]).catch(() => null));
  }
  return loaded.get(f.id)!;
}

export function newCanvas(w: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = w; // square sheet
  return c;
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Paper colour with a faint fibre texture and darker edges. */
export function drawBlank(c: HTMLCanvasElement, color: string) {
  const x = c.getContext('2d')!;
  const { width: w, height: h } = c;
  x.fillStyle = color;
  x.fillRect(0, 0, w, h);
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, 'rgba(255,255,255,0.10)');
  g.addColorStop(1, 'rgba(60,40,10,0.10)');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  // fibres
  let s = 12345;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.globalAlpha = 0.05;
  x.strokeStyle = shade(color, -0.35);
  x.lineWidth = Math.max(1, w / 900);
  for (let i = 0; i < 260; i++) {
    const px = rnd() * w, py = rnd() * h, a = rnd() * Math.PI, l = (4 + rnd() * 14) * (w / 1024);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  x.globalAlpha = 1;
}

function wrap(x: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const test = line ? `${line} ${word}` : word;
      if (x.measureText(test).width <= maxW || !line) {
        // Break a single word that is wider than the line.
        if (!line && x.measureText(word).width > maxW) {
          let chunk = '';
          for (const ch of word) {
            if (x.measureText(chunk + ch).width > maxW) { out.push(chunk); chunk = ch; } else chunk += ch;
          }
          line = chunk;
        } else line = test;
      } else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}

export function drawStars(x: CanvasRenderingContext2D, cx: number, cy: number, size: number, value: number, ink: string) {
  for (let i = 0; i < 5; i++) {
    const ox = cx + i * size * 1.15 + size / 2, oy = cy + size / 2;
    x.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? size / 2 : size / 4.6;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      x.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
    }
    x.closePath();
    if (i < value) { x.fillStyle = '#e8a33d'; x.fill(); }
    x.lineWidth = size / 14;
    x.strokeStyle = i < value ? '#b5741c' : ink;
    x.globalAlpha = i < value ? 1 : 0.35;
    x.stroke();
    x.globalAlpha = 1;
  }
}

interface Item { kind: 'stars' | 'body' | 'sign' | 'labelled'; label?: string; value: string | number }

function layout(x: CanvasRenderingContext2D, w: number, _h: number, items: Item[], top: number, bottom: number, scale: number, ink: string, dry: boolean): number {
  const m = w * 0.09;
  const maxW = w - m * 2;
  let y = top;
  for (const it of items) {
    if (it.kind === 'stars') {
      const size = w * 0.075 * Math.min(1, scale * 1.2);
      if (!dry) drawStars(x, m, y, size, Number(it.value) || 0, ink);
      y += size + w * 0.04 * scale;
    } else if (it.kind === 'body' || it.kind === 'labelled') {
      if (it.label) {
        x.font = `600 ${w * 0.026}px ${SANS}`;
        if (!dry) { x.fillStyle = ink; x.globalAlpha = 0.45; x.fillText(it.label.toUpperCase(), m, y + w * 0.026); x.globalAlpha = 1; }
        y += w * 0.04;
      }
      const fs = w * (it.kind === 'body' ? 0.078 : 0.06) * scale;
      x.font = hand('regular', fs);
      const lines = wrap(x, String(it.value), maxW);
      for (const line of lines) {
        if (!dry) { x.fillStyle = ink; x.fillText(line, m, y + fs * 0.85); }
        y += fs * 1.12;
      }
      y += w * 0.035 * scale;
    } else if (it.kind === 'sign') {
      const fs = w * 0.07 * Math.min(1, scale * 1.15);
      x.font = hand('bold', fs);
      y = Math.max(y, bottom - fs * 1.2);
      if (!dry) { x.fillStyle = ink; x.textAlign = 'right'; x.fillText(`— ${it.value}`, w - m, y + fs * 0.85); x.textAlign = 'left'; }
      y += fs * 1.2;
    }
  }
  return y;
}

function fit(x: CanvasRenderingContext2D, w: number, h: number, items: Item[], top: number, bottom: number, ink: string, maxScale = 1) {
  // Start large so short reviews fill the card, shrink until everything fits.
  let scale = maxScale;
  while (scale > 0.3 && layout(x, w, h, items, top, bottom, scale, ink, true) > bottom) scale *= 0.9;
  layout(x, w, h, items, top, bottom, scale, ink, false);
}

const INK = '#2b2620';

/** Tablet: the guest's own answers in handwriting under the heading. */
export function drawKioskPaper(c: HTMLCanvasElement, color: string, heading: string, fields: FormField[], answers: Record<string, string | number>) {
  drawBlank(c, color);
  const x = c.getContext('2d')!;
  const w = c.width, h = c.height, m = w * 0.09;
  x.textBaseline = 'alphabetic';
  x.fillStyle = INK;
  x.font = hand('bold', w * 0.085);
  const hl = wrap(x, heading, w - m * 2);
  let y = h * 0.075;
  for (const l of hl) { x.fillText(l, m, y + w * 0.07); y += w * 0.09; }
  y += w * 0.03;
  const items: Item[] = [];
  for (const f of fields) {
    const v = answers[f.key];
    if (v === undefined || v === '' || isContactField(f)) continue;
    if (f.type === 'rating') items.push({ kind: 'stars', value: v });
    else items.push({ kind: 'labelled', label: f.label, value: v });
  }
  fit(x, w, h, items, y, h * 0.93, INK);
}

/** TV: only the fields marked "show on board", never contact details. */
export function drawBoardPaper(c: HTMLCanvasElement, review: Review, fields: FormField[]) {
  drawBlank(c, review.paper_color || '#fdf6e3');
  const x = c.getContext('2d')!;
  const w = c.width, h = c.height, m = w * 0.09;
  const show = boardFields(fields);
  const a = review.answers;
  const items: Item[] = [];
  const rating = show.find((f) => f.type === 'rating' && a[f.key] !== undefined && a[f.key] !== '');
  if (rating) items.push({ kind: 'stars', value: a[rating.key] });
  for (const f of show) if ((f.type === 'textarea') && a[f.key]) items.push({ kind: 'body', value: a[f.key] });
  for (const f of show) if (f.type === 'select' && a[f.key]) items.push({ kind: 'labelled', label: f.label, value: a[f.key] });
  const texts = show.filter((f) => f.type === 'text' && a[f.key]);
  // The first short text field (usually the name) becomes the signature.
  const [sign, ...rest] = texts;
  for (const f of rest) items.push({ kind: 'labelled', label: f.label, value: a[f.key] });
  if (sign) items.push({ kind: 'sign', value: a[sign.key] });

  x.textBaseline = 'alphabetic';
  fit(x, w, h, items, h * 0.08, h * 0.9, INK, 1.9);
  // date, bottom-left
  const d = new Date(review.thrown_at ?? review.created_at);
  x.font = `500 ${w * 0.03}px ${SANS}`;
  x.fillStyle = INK;
  x.globalAlpha = 0.4;
  x.fillText(d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), m, h * 0.955);
  x.globalAlpha = 1;
}
