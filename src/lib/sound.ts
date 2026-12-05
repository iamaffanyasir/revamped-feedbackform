// Crumple and whoosh are synthesised with Web Audio, so there are no sound files to license or load.
let ctx: AudioContext | null = null;
const ac = () => {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
};

/** Call from a touch handler so the browser lets audio start. */
export const unlockAudio = () => { try { ac(); } catch { /* no audio */ } };

function noiseBuffer(a: AudioContext, seconds: number) {
  const b = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export function playCrumple(duration = 0.9) {
  try {
    const a = ac();
    const t0 = a.currentTime;
    const out = a.createGain();
    out.gain.value = 0.55;
    out.connect(a.destination);
    // Dozens of short, randomly filtered crackles, denser in the middle of the crumple.
    const buf = noiseBuffer(a, 0.08);
    const n = 70;
    for (let i = 0; i < n; i++) {
      const x = Math.random();
      const t = t0 + duration * (0.5 - 0.5 * Math.cos(Math.PI * x)) * 0.95;
      const src = a.createBufferSource();
      src.buffer = buf;
      const bp = a.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1200 + Math.random() * 5000;
      bp.Q.value = 0.8 + Math.random() * 3;
      const g = a.createGain();
      const len = 0.01 + Math.random() * 0.05;
      const peak = 0.2 + Math.random() * 0.8;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(bp).connect(g).connect(out);
      src.start(t, Math.random() * 0.02, len + 0.01);
    }
  } catch { /* audio unavailable */ }
}

export function playWhoosh(duration = 0.55) {
  try {
    const a = ac();
    const t = a.currentTime;
    const src = a.createBufferSource();
    src.buffer = noiseBuffer(a, duration + 0.1);
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + duration * 0.6);
    bp.frequency.exponentialRampToValueAtTime(900, t + duration);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + duration * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(bp).connect(g).connect(a.destination);
    src.start(t);
    src.stop(t + duration + 0.05);
  } catch { /* audio unavailable */ }
}

export function playPop() {
  try {
    const a = ac();
    const t = a.currentTime;
    const o = a.createOscillator();
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    const g = a.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.16);
  } catch { /* audio unavailable */ }
}
