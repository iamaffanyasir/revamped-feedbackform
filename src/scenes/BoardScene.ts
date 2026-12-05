import * as THREE from 'three';
import gsap from 'gsap';
import { CREASE_VARIANTS, SHEET_H, SHEET_W, canvasTexture, creasedNormalMap, makeLights, makeRenderer, paperGeometry, paperMaterial, viewSize, type Quality } from './paper';
import { playCrumple, playPop } from '../lib/sound';

interface Card {
  id: string;
  mesh: THREE.Mesh;
  tape: THREE.Mesh;
  tex: THREE.CanvasTexture;
  mat: THREE.MeshStandardMaterial;
  seed: number;
}

interface Slot { x: number; y: number; s: number; rz: number }

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };

export interface BoardOptions { quality: Quality; count: number; layout: 'grid' | 'scatter'; titleSpace: number }

export class BoardScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  private cards: Card[] = []; // newest first
  private view = { w: 1, h: 1 };
  private ro: ResizeObserver;
  private tapeGeo = new THREE.PlaneGeometry(0.62, 0.17);
  private busy = false;
  private container: HTMLElement;
  private opts: BoardOptions;

  constructor(container: HTMLElement, opts: BoardOptions) {
    this.container = container;
    this.opts = opts;
    this.renderer = makeRenderer(container, opts.quality);
    makeLights(this.scene, this.renderer);
    this.camera.position.set(0, 0, 10);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(() => this.renderer.render(this.scene, this.camera));
  }

  get isBusy() { return this.busy; }
  has(id: string) { return this.cards.some((c) => c.id === id); }
  ids() { return this.cards.map((c) => c.id); }

  private resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.view = viewSize(this.camera, 0);
    if (!this.busy) this.cards.forEach((c, i) => this.place(c, this.slots()[i], false));
  }

  setOptions(o: Partial<BoardOptions>) {
    this.opts = { ...this.opts, ...o };
    while (this.cards.length > this.opts.count) this.disposeCard(this.cards.pop()!);
    if (!this.busy) this.cards.forEach((c, i) => this.place(c, this.slots()[i], true));
  }

  /** Grid that makes the cards as large as possible for this many slots. */
  /** Slots for `n` cards (defaults to the cards on the board), never more than the board size. */
  private slots(n = this.cards.length): Slot[] {
    n = Math.max(1, Math.min(this.opts.count, n));
    const top = this.view.h / 2 - this.view.h * this.opts.titleSpace;
    const areaW = this.view.w * 0.95, areaH = top + this.view.h / 2 - this.view.h * 0.03;
    let best = { cols: 1, rows: n, s: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const s = Math.min(areaW / cols / SHEET_W, areaH / rows / SHEET_H) * 0.86;
      if (s > best.s) best = { cols, rows, s };
    }
    // Keep cards together instead of spreading them to the screen edges.
    const cellW = Math.min(areaW / best.cols, SHEET_W * best.s * 1.22), cellH = areaH / best.rows;
    const out: Slot[] = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / best.cols), c = i % best.cols;
      // Centre a short last row.
      const inRow = r === best.rows - 1 ? n - r * best.cols : best.cols;
      const x0 = -((inRow - 1) * cellW) / 2;
      out.push({ x: x0 + c * cellW, y: top - cellH * (r + 0.5), s: best.s, rz: 0 });
    }
    return out;
  }

  private slotFor(card: Card, base: Slot): Slot {
    if (this.opts.layout === 'grid') return base;
    const a = card.seed, b = hash(card.id + 'y'), c = hash(card.id + 'r');
    return {
      x: base.x + (a - 0.5) * SHEET_W * base.s * 0.12,
      y: base.y + (b - 0.5) * SHEET_H * base.s * 0.08,
      s: base.s * 1.04,
      rz: THREE.MathUtils.degToRad((c - 0.5) * 8), // ±4°
    };
  }

  private place(card: Card, base: Slot | undefined, animate: boolean, duration = 0.9) {
    if (!base) return;
    const s = this.slotFor(card, base);
    const m = card.mesh;
    if (animate) {
      gsap.to(m.position, { x: s.x, y: s.y, z: 0, duration, ease: 'power3.inOut' });
      gsap.to(m.scale, { x: s.s, y: s.s, z: s.s, duration, ease: 'power3.inOut' });
      gsap.to(m.rotation, { x: 0, y: 0, z: s.rz, duration, ease: 'power3.inOut' });
    } else {
      m.position.set(s.x, s.y, 0);
      m.scale.setScalar(s.s);
      m.rotation.set(0, 0, s.rz);
    }
  }

  private makeCard(id: string, canvas: HTMLCanvasElement): Card {
    const tex = canvasTexture(canvas, this.renderer);
    const seed = hash(id);
    // Every card has been crumpled once, so it shows fold lines; one of a few patterns per card.
    const variant = Math.floor(hash(id + 'c') * CREASE_VARIANTS);
    const mat = paperMaterial(tex, creasedNormalMap(variant), 1);
    const mesh = new THREE.Mesh(paperGeometry(this.opts.quality, variant), mat);
    mesh.morphTargetInfluences = [0, 1];
    const tape = new THREE.Mesh(this.tapeGeo, new THREE.MeshStandardMaterial({ color: 0xf3ecd2, transparent: true, opacity: 0.78, roughness: 0.6, side: THREE.DoubleSide }));
    tape.position.set((seed - 0.5) * 0.4, SHEET_H / 2 - 0.02, 0.01);
    tape.rotation.z = (hash(id + 't') - 0.5) * 0.5;
    mesh.add(tape);
    this.scene.add(mesh);
    return { id, mesh, tape, tex, mat, seed };
  }

  private disposeCard(c: Card) {
    gsap.killTweensOf([c.mesh.position, c.mesh.scale, c.mesh.rotation]);
    this.scene.remove(c.mesh);
    c.tex.dispose();
    c.mat.dispose();
    (c.tape.material as THREE.Material).dispose();
  }

  /** Puts reviews on the board instantly (start-up and resync). Newest first. */
  setCards(list: { id: string; canvas: HTMLCanvasElement }[]) {
    this.cards.forEach((c) => this.disposeCard(c));
    this.cards = list.slice(0, this.opts.count).map((r) => this.makeCard(r.id, r.canvas));
    const sl = this.slots();
    this.cards.forEach((c, i) => this.place(c, sl[i], false));
  }

  /** Re-draws a card already on the board (e.g. after the fields changed). */
  updateCanvas(id: string, canvas: HTMLCanvasElement) {
    const c = this.cards.find((x) => x.id === id);
    if (!c) return;
    c.tex.image = canvas;
    c.tex.needsUpdate = true;
  }

  /** Removes a card (hidden or deleted in the dashboard) and closes the gap. */
  remove(id: string) {
    const i = this.cards.findIndex((c) => c.id === id);
    if (i < 0) return;
    const [c] = this.cards.splice(i, 1);
    gsap.to(c.mesh.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.5, ease: 'back.in(1.6)', onComplete: () => this.disposeCard(c) });
    const sl = this.slots();
    this.cards.forEach((card, k) => this.place(card, sl[k], true, 0.7));
  }

  /**
   * The full catch: a ball is tossed up from below the screen, bounces once, unfolds facing the camera,
   * holds, then shrinks into slot 1 while the others shift and the oldest crumples away.
   */
  async catchReview(id: string, canvas: HTMLCanvasElement, holdSeconds = 4): Promise<void> {
    if (this.has(id)) return;
    this.busy = true;
    const card = this.makeCard(id, canvas);
    const m = card.mesh, infl = m.morphTargetInfluences!;
    infl[0] = 1;
    infl[1] = 0;
    card.tape.visible = false;
    const zFront = 4;
    const vh = viewSize(this.camera, zFront).h;
    const ballScale = (vh * 0.24) / 0.9;
    m.scale.setScalar(ballScale);
    m.position.set((card.seed - 0.5) * 2.5, -vh / 2 - 1.2, zFront); // thrown up from below the screen
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.renderOrder = 10;

    const floorY = -vh * 0.12;
    const o = { k: 1 };
    const bigScale = (vh * 0.8) / SHEET_H;

    await new Promise<void>((done) => {
      const tl = gsap.timeline({ onComplete: done });
      // tossed up from below: rises past the middle, drops back, one small bounce, settles
      tl.to(m.position, { y: floorY + vh * 0.2, x: 0, duration: 0.7, ease: 'power2.out' });
      tl.to(m.rotation, { x: '-=4', y: '+=2', duration: 0.7, ease: 'power1.out' }, '<');
      tl.to(m.position, { y: floorY, duration: 0.38, ease: 'power2.in' });
      tl.add(() => playPop());
      tl.to(m.position, { y: floorY + vh * 0.06, duration: 0.16, ease: 'power2.out' });
      tl.to(m.position, { y: floorY, duration: 0.16, ease: 'power2.in' });
      tl.to(m.rotation, { x: '-=1', duration: 0.5, ease: 'none' }, '<-0.16');
      // unfold to face the camera
      tl.add(() => playCrumple(0.8), '+=0.15');
      tl.to(o, { k: 0, duration: 1.15, ease: 'power2.inOut', onUpdate: () => { infl[0] = o.k; infl[1] = 1 - o.k; } }, '<');
      tl.to(m.rotation, { x: 0, y: 0, z: 0, duration: 1.15, ease: 'power2.inOut' }, '<');
      tl.to(m.scale, { x: bigScale, y: bigScale, z: bigScale, duration: 1.15, ease: 'power2.inOut' }, '<');
      tl.to(m.position, { x: 0, y: 0, duration: 1.15, ease: 'power2.inOut' }, '<');
      tl.to({}, { duration: holdSeconds });
    });

    // Pin: shift everyone along; the card past the limit crumples and drops out.
    this.cards.unshift(card);
    const sl = this.slots();
    const leaving = this.cards.length > this.opts.count ? this.cards.splice(this.opts.count) : [];
    for (const c of leaving) {
      const lo = { k: 0 };
      c.tape.visible = false;
      gsap.to(lo, { k: 1, duration: 0.7, ease: 'power2.in', onUpdate: () => { c.mesh.morphTargetInfluences![0] = lo.k; c.mesh.morphTargetInfluences![1] = 1 - lo.k; } });
      gsap.to(c.mesh.position, { y: -this.view.h / 2 - 2, z: 1, duration: 1.0, delay: 0.55, ease: 'power2.in', onComplete: () => this.disposeCard(c) });
      gsap.to(c.mesh.rotation, { x: 2, z: '+=2', duration: 1.5, ease: 'power1.in' });
    }
    this.cards.forEach((c, i) => { if (i > 0) this.place(c, sl[i], true, 0.9); });
    await new Promise<void>((done) => {
      const s = this.slotFor(card, sl[0]);
      const tl = gsap.timeline({ onComplete: done, delay: 0.15 });
      tl.to(m.position, { x: s.x, y: s.y, z: 0, duration: 1.0, ease: 'power3.inOut' });
      tl.to(m.scale, { x: s.s, y: s.s, z: s.s, duration: 1.0, ease: 'power3.inOut' }, '<');
      tl.to(m.rotation, { z: s.rz, duration: 1.0, ease: 'power3.inOut' }, '<');
      tl.add(() => { card.tape.visible = true; m.renderOrder = 0; });
      tl.to({}, { duration: 0.4 });
    });
    this.busy = false;
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.ro.disconnect();
    this.cards.forEach((c) => this.disposeCard(c));
    this.tapeGeo.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
