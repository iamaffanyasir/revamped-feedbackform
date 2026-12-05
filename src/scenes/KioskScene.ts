import * as THREE from 'three';
import gsap from 'gsap';
import { BALL_R, SHEET_H, SHEET_W, canvasTexture, makeLights, makeRenderer, paperGeometry, paperMaterial, shadowBlob, viewSize, type Quality } from './paper';
import { drawBlank, newCanvas } from './drawPaper';
import { playCrumple, playWhoosh } from '../lib/sound';

export type KioskPhase = 'entering' | 'sheet' | 'crumpling' | 'ball' | 'flying';

export interface KioskSceneEvents {
  /** Screen rectangle of the flat sheet, for placing the HTML form over it. */
  onRect(r: { left: number; top: number; width: number; height: number }): void;
  onPhase(p: KioskPhase): void;
  /** The ball left the top of the screen. */
  onThrown(auto: boolean): void;
  /** A release that was too weak to count as a throw. */
  onWeakFlick(): void;
}

const THROW_SPEED = 1.5; // screen-heights per second, upward
const AUTO_THROW_MS = 20_000;

export class KioskScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private mesh: THREE.Mesh;
  private mat: THREE.MeshStandardMaterial;
  private canvas = newCanvas(1024);
  private tex: THREE.CanvasTexture;
  private shadow = shadowBlob();
  private ro: ResizeObserver;
  private phase: KioskPhase = 'sheet';
  private view = { w: 1, h: 1 };
  private last = performance.now();
  private elapsed = 0;

  // ball physics (world units, z = 0 plane)
  private p = new THREE.Vector2();
  private v = new THREE.Vector2();
  private home = new THREE.Vector2(0, -0.1);
  private dragging = false;
  private target = new THREE.Vector2();
  private samples: { t: number; x: number; y: number }[] = [];
  private floatAmt = 0;
  private lastTouch = performance.now();
  private pointerId: number | null = null;
  private spin = new THREE.Vector3();

  private container: HTMLElement;
  private quality: Quality;
  private ev: KioskSceneEvents;

  constructor(container: HTMLElement, quality: Quality, ev: KioskSceneEvents) {
    this.container = container;
    this.quality = quality;
    this.ev = ev;
    this.renderer = makeRenderer(container, quality);
    makeLights(this.scene, this.renderer);
    this.tex = canvasTexture(this.canvas, this.renderer);
    this.mat = paperMaterial(this.tex);
    this.mesh = new THREE.Mesh(paperGeometry(quality), this.mat);
    this.mesh.morphTargetInfluences = [0, 0];
    this.scene.add(this.mesh);
    this.shadow.visible = false;
    this.scene.add(this.shadow);

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.up);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(this.tick);
  }

  private setPhase(p: KioskPhase) { this.phase = p; this.ev.onPhase(p); }

  private resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit the sheet with a margin, whichever side is tighter.
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const needH = SHEET_H / 0.88, needW = SHEET_W / 0.9;
    const visH = Math.max(needH, needW / this.camera.aspect);
    this.camera.position.set(0, 0, visH / (2 * tan));
    this.camera.updateProjectionMatrix();
    this.view = viewSize(this.camera, 0);
    this.home.set(0, -this.view.h * 0.04);
    this.emitRect();
  }

  private emitRect() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    const pxPerUnit = h / this.view.h;
    const sw = SHEET_W * pxPerUnit, sh = SHEET_H * pxPerUnit;
    this.ev.onRect({ left: (w - sw) / 2, top: (h - sh) / 2, width: sw, height: sh });
  }

  /** Blank sheet in this colour; the HTML form sits on top of it. */
  setBlank(color: string) {
    drawBlank(this.canvas, color);
    this.tex.needsUpdate = true;
  }

  /** Slides a fresh sheet up from below. */
  enterSheet(color: string) {
    this.setPhase('entering');
    this.setBlank(color);
    gsap.killTweensOf(this.mesh.position); gsap.killTweensOf(this.mesh.rotation); gsap.killTweensOf(this.mesh.scale);
    this.mesh.morphTargetInfluences![0] = 0;
    this.mesh.rotation.set(0.25, 0, -0.04);
    this.mesh.scale.setScalar(1);
    this.mesh.position.set(0, -this.view.h * 1.05, 0);
    this.mesh.visible = true;
    this.shadow.visible = false;
    gsap.to(this.mesh.position, { y: 0, duration: 0.75, ease: 'power3.out' });
    gsap.to(this.mesh.rotation, { x: 0, z: 0, duration: 0.85, ease: 'power3.out', onComplete: () => this.setPhase('sheet') });
  }

  /** Shows the written sheet, then morphs it into a crumpled ball that floats. */
  crumple(written: HTMLCanvasElement): Promise<void> {
    const ctx = this.canvas.getContext('2d')!;
    ctx.drawImage(written, 0, 0, this.canvas.width, this.canvas.height);
    this.tex.needsUpdate = true;
    this.setPhase('crumpling');
    const infl = this.mesh.morphTargetInfluences!;
    const o = { k: 0 };
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          this.p.set(this.mesh.position.x, this.mesh.position.y);
          this.v.set(0, 0);
          this.floatAmt = 0;
          this.lastTouch = performance.now();
          this.shadow.visible = this.quality === 'high';
          this.setPhase('ball');
          resolve();
        },
      });
      // A tiny squeeze first, then the crumple.
      tl.to(this.mesh.scale, { x: 0.97, y: 1.01, duration: 0.12, ease: 'power1.out' });
      tl.add(() => playCrumple(0.95));
      tl.to(o, { k: 1, duration: 0.95, ease: 'power3.inOut', onUpdate: () => { infl[0] = o.k; } }, '>');
      tl.to(this.mesh.scale, { x: 1.05, y: 1.05, z: 1.05, duration: 0.95, ease: 'power3.inOut' }, '<');
      tl.to(this.mesh.rotation, { x: 0.9, y: Math.PI * 1.35, z: 0.5, duration: 1.0, ease: 'power2.inOut' }, '<');
      tl.to(this.mesh.position, { x: this.home.x, y: this.home.y, duration: 0.9, ease: 'power2.inOut' }, '<0.1');
    });
  }

  private ballRadius() { return BALL_R * this.mesh.scale.x * 1.05; }

  private toWorld(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
    return new THREE.Vector2((nx * this.view.w) / 2, (ny * this.view.h) / 2);
  }

  private down = (e: PointerEvent) => {
    this.lastTouch = performance.now();
    if (this.phase !== 'ball' || this.dragging) return;
    const w = this.toWorld(e);
    // Generous grab: anywhere near the ball; a touch far away pulls the ball to the finger.
    this.dragging = true;
    this.pointerId = e.pointerId;
    try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* some browsers refuse; dragging still works */ }
    this.target.copy(w);
    this.samples = [{ t: performance.now(), x: w.x, y: w.y }];
  };

  private move = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId !== this.pointerId) return;
    this.lastTouch = performance.now();
    const w = this.toWorld(e);
    this.target.copy(w);
    this.samples.push({ t: performance.now(), x: w.x, y: w.y });
    if (this.samples.length > 6) this.samples.shift();
  };

  private up = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId !== this.pointerId) return;
    this.dragging = false;
    this.pointerId = null;
    this.lastTouch = performance.now();
    const s = this.samples;
    const now = performance.now();
    // Release velocity from the recent samples (ignore a finger that stopped before lifting).
    const recent = s.filter((q) => now - q.t < 120);
    if (recent.length >= 2) {
      const a = recent[0], b = recent[recent.length - 1];
      const dt = Math.max(0.016, (b.t - a.t) / 1000);
      this.v.set((b.x - a.x) / dt, (b.y - a.y) / dt);
    }
    const maxV = this.view.h * 6;
    if (this.v.length() > maxV) this.v.setLength(maxV);
    if (this.v.y > THROW_SPEED * this.view.h) this.throwBall(false);
    else this.ev.onWeakFlick();
  };

  /** Starts the fly-out; also used for the 20 s auto-throw. */
  throwBall(auto: boolean) {
    if (this.phase !== 'ball') return;
    if (auto) this.v.set((Math.random() - 0.5) * this.view.w * 0.4, this.view.h * 2.4);
    this.v.y = Math.max(this.v.y, this.view.h * 2);
    this.dragging = false;
    this.setPhase('flying');
    playWhoosh();
    this.autoThrown = auto;
  }
  private autoThrown = false;

  private tick = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.elapsed += dt;
    const t = this.elapsed;
    const R = this.ballRadius();
    const halfW = this.view.w / 2, halfH = this.view.h / 2;

    if (this.phase === 'ball') {
      if (this.dragging) {
        const prev = this.p.clone();
        this.p.lerp(this.target, Math.min(1, dt * 22));
        this.v.copy(this.p).sub(prev).divideScalar(Math.max(dt, 1e-3));
        this.floatAmt = Math.max(0, this.floatAmt - dt * 4);
      } else {
        // Spring back to the floating spot, with damping.
        const ax = (this.home.x - this.p.x) * 16 - this.v.x * 4.2;
        const ay = (this.home.y - this.p.y) * 16 - this.v.y * 4.2;
        this.v.x += ax * dt; this.v.y += ay * dt;
        this.p.addScaledVector(this.v, dt);
        const settled = this.v.length() < 0.3 && this.p.distanceTo(this.home) < 0.15;
        this.floatAmt = Math.min(1, this.floatAmt + (settled ? dt * 1.5 : -dt * 3));
        this.floatAmt = Math.max(0, this.floatAmt);
      }
      // Screen edges are walls (top too, until a real throw).
      if (this.p.x < -halfW + R) { this.p.x = -halfW + R; this.v.x = Math.abs(this.v.x) * 0.6; }
      if (this.p.x > halfW - R) { this.p.x = halfW - R; this.v.x = -Math.abs(this.v.x) * 0.6; }
      if (this.p.y < -halfH + R) { this.p.y = -halfH + R; this.v.y = Math.abs(this.v.y) * 0.6; }
      if (this.p.y > halfH - R && !this.dragging) { this.p.y = halfH - R; this.v.y = -Math.abs(this.v.y) * 0.6; }

      const bob = Math.sin(t * 2.1) * 0.08 * this.floatAmt;
      this.mesh.position.set(this.p.x, this.p.y + bob, 0);
      this.spin.set(-this.v.y * 0.9, this.v.x * 0.9, -this.v.x * 0.3);
      this.mesh.rotation.x += (this.spin.x * dt) + 0.15 * dt * this.floatAmt;
      this.mesh.rotation.y += (this.spin.y * dt) + 0.35 * dt * this.floatAmt;
      this.mesh.rotation.z += this.spin.z * dt;

      this.shadow.position.set(this.p.x, this.home.y - R - 0.42, -0.4);
      const lift = Math.max(0, this.p.y + bob - this.home.y);
      const s = R * 2.6 * (1 + lift * 0.25);
      this.shadow.scale.set(s, s * 0.32, 1);
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - lift * 0.6);

      if (!this.dragging && performance.now() - this.lastTouch > AUTO_THROW_MS) this.throwBall(true);
    } else if (this.phase === 'flying') {
      this.v.y += this.view.h * 0.8 * dt; // keeps accelerating out of frame
      this.v.x *= 1 - dt * 0.5;
      this.p.addScaledVector(this.v, dt);
      if (this.p.x < -halfW + R) { this.p.x = -halfW + R; this.v.x = Math.abs(this.v.x) * 0.6; }
      if (this.p.x > halfW - R) { this.p.x = halfW - R; this.v.x = -Math.abs(this.v.x) * 0.6; }
      this.mesh.position.set(this.p.x, this.p.y, this.mesh.position.z - dt * 2.5);
      this.mesh.rotation.x -= this.v.y * dt * 0.8;
      this.mesh.rotation.z -= this.v.x * dt * 0.8;
      (this.shadow.material as THREE.MeshBasicMaterial).opacity *= 1 - dt * 8;
      if (this.p.y - R > halfH * 1.25 + 0.5) {
        this.mesh.visible = false;
        this.shadow.visible = false;
        this.phase = 'entering'; // the page decides the next sheet's colour
        this.ev.onThrown(this.autoThrown);
      }
    }
    this.renderer.render(this.scene, this.camera);
  };

  /** Any touch on the page counts as activity for the auto-throw timer. */
  touched() { this.lastTouch = performance.now(); }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.ro.disconnect();
    gsap.killTweensOf([this.mesh.position, this.mesh.rotation, this.mesh.scale]);
    this.tex.dispose();
    this.mat.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
