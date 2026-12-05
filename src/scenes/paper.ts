import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeNoise } from './noise';

// Square sheet (about the same area as A4, so the ball stays the same size).
export const SHEET_W = 2.5;
export const SHEET_H = 2.5;
export const BALL_R = 0.45;

export type Quality = 'high' | 'low';

const geoCache = new Map<string, THREE.BufferGeometry>();

// ---------------------------------------------------------------- creases
// A sheet that has been balled up and smoothed out again has straight fold lines
// running across it. Each fold is a sharp V that flattens out a little way off,
// and many of them overlapping give the faceted look of real crumpled paper.

interface Fold { px: number; py: number; nx: number; ny: number; a: number; c: number }

function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function folds(seed: number, count: number, amp: number, width: number): Fold[] {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    const ang = r() * Math.PI;
    return {
      px: (r() - 0.5) * SHEET_W, py: (r() - 0.5) * SHEET_H,
      nx: Math.cos(ang), ny: Math.sin(ang),
      a: (r() * 2 - 1) * amp * (0.35 + 0.65 * r()),
      c: width * (0.6 + 0.8 * r()),
    };
  });
}

function foldHeight(fs: Fold[], x: number, y: number) {
  let h = 0;
  for (const f of fs) {
    const d = Math.abs((x - f.px) * f.nx + (y - f.py) * f.ny);
    h += f.a * f.c * Math.tanh(d / f.c); // sharp at the fold, smooth further out
  }
  return h;
}

export const CREASE_VARIANTS = 3;
const bigFolds = (v: number) => folds(101 + v * 17, 22, 0.32, 0.3);
const fineFolds = (v: number) => folds(907 + v * 31, 110, 0.22, 0.05);

/**
 * The sheet with two morph targets:
 *  0: the crumpled ball,
 *  1: the same sheet smoothed out again, with fold lines (used on the TV board).
 * Influences [0, 0] = fresh sheet. Computed once per quality and crease variant.
 */
export function paperGeometry(quality: Quality, variant = 0): THREE.BufferGeometry {
  const k = `${quality}-${variant}`;
  const hit = geoCache.get(k);
  if (hit) return hit;
  const [sx, sy] = quality === 'high' ? [116, 116] : [58, 58];
  const g = new THREE.PlaneGeometry(SHEET_W, SHEET_H, sx, sy);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const n = makeNoise(7);
  const n2 = makeNoise(31);

  const ball = new Float32Array(pos.count * 3);
  const creased = new Float32Array(pos.count * 3);
  const big = bigFolds(variant);
  const rmax = Math.hypot(SHEET_W / 2, SHEET_H / 2);
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    // Idle sheet: a faint crease so it never looks perfectly flat.
    const z0 = 0.018 * n.fbm(x * 0.9, y * 0.9, 0.5, 3) + 0.006 * (n2.ridged(x * 2.2, y * 2.2, 1.7, 2) - 0.5);
    pos.setZ(i, z0);
    // Smoothed-out sheet: fold lines, and slightly smaller because creases take up paper.
    creased[i * 3] = x * 0.985;
    creased[i * 3 + 1] = y * 0.985;
    creased[i * 3 + 2] = z0 * 0.5 + foldHeight(big, x, y);

    // Ball: the sheet centre becomes the front pole, its edges wrap round to the back.
    const px = (uv.getX(i) - 0.5) * SHEET_W, py = (uv.getY(i) - 0.5) * SHEET_H;
    const r = Math.hypot(px, py) / rmax;
    const theta = r * Math.PI * 0.985;
    const phi = Math.atan2(py, px);
    d.set(Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta));
    // Creases: ridged noise on the radius plus a little sideways shear.
    const crease = n.ridged(d.x * 2.4 + 3, d.y * 2.4, d.z * 2.4, 4);
    const fine = n2.noise3(d.x * 7, d.y * 7, d.z * 7);
    const rad = BALL_R * (1 + 0.28 * (crease - 0.45) + 0.05 * fine);
    ball[i * 3] = d.x * rad + 0.03 * n2.noise3(d.x * 4, d.y * 4 + 9, d.z * 4);
    ball[i * 3 + 1] = d.y * rad + 0.03 * n2.noise3(d.x * 4 + 5, d.y * 4, d.z * 4);
    ball[i * 3 + 2] = d.z * rad;
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();

  // Normals for the ball shape, so lighting stays right while morphing.
  const tmp = new THREE.BufferGeometry();
  tmp.setIndex(g.index);
  tmp.setAttribute('position', new THREE.BufferAttribute(ball, 3));
  tmp.computeVertexNormals();

  const tmp2 = new THREE.BufferGeometry();
  tmp2.setIndex(g.index);
  tmp2.setAttribute('position', new THREE.BufferAttribute(creased, 3));
  tmp2.computeVertexNormals();

  g.morphAttributes.position = [new THREE.BufferAttribute(ball, 3), new THREE.BufferAttribute(creased, 3)];
  g.morphAttributes.normal = [tmp.attributes.normal as THREE.BufferAttribute, tmp2.attributes.normal as THREE.BufferAttribute];
  g.morphTargetsRelative = false;
  g.computeBoundingSphere();
  // The ball is smaller than the sheet, so the sheet's bounds cover both.
  geoCache.set(k, g);
  return g;
}

let normalMap: THREE.DataTexture | null = null;
/** Crumpled-paper normal map, generated in code (no texture download needed). */
export function paperNormalMap(): THREE.DataTexture {
  if (normalMap) return normalMap;
  const S = 256;
  const n = makeNoise(99);
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    h[y * S + x] = n.ridged(u * 5, v * 7, 0.3, 4) * 0.8 + n.fbm(u * 40, v * 40, 2, 2) * 0.12;
  }
  const data = new Uint8Array(S * S * 4);
  const str = 2.2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const l = h[y * S + ((x - 1 + S) % S)], r = h[y * S + ((x + 1) % S)];
    const t = h[((y - 1 + S) % S) * S + x], b = h[((y + 1) % S) * S + x];
    let nx = (l - r) * str, ny = (b - t) * str, nz = 1;
    const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    const i = (y * S + x) * 4;
    data[i] = (nx * 0.5 + 0.5) * 255; data[i + 1] = (ny * 0.5 + 0.5) * 255; data[i + 2] = (nz * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  normalMap = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.needsUpdate = true;
  return normalMap;
}

const creaseMaps = new Map<number, THREE.DataTexture>();
/**
 * Normal map with sharp fold lines for a smoothed-out sheet: the same big folds as the
 * geometry (crisp here, where the mesh can only show them softly) plus many small ones.
 */
export function creasedNormalMap(variant: number): THREE.DataTexture {
  const hit = creaseMaps.get(variant);
  if (hit) return hit;
  const S = 512;
  const big = bigFolds(variant), fine = fineFolds(variant);
  const n = makeNoise(500 + variant);
  const h = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    // Row j is v = j / S (DataTexture rows start at v = 0), so +y in the sheet.
    const x = (i / (S - 1) - 0.5) * SHEET_W, y = (j / (S - 1) - 0.5) * SHEET_H;
    h[j * S + i] = 0.7 * foldHeight(big, x, y) + foldHeight(fine, x, y) + 0.0015 * n.fbm(x * 30, y * 30, 1, 2);
  }
  const data = new Uint8Array(S * S * 4);
  const px = SHEET_W / (S - 1);
  const K = 1.3;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const l = h[j * S + Math.max(0, i - 1)], r = h[j * S + Math.min(S - 1, i + 1)];
    const b = h[Math.max(0, j - 1) * S + i], t = h[Math.min(S - 1, j + 1) * S + i];
    let nx = (-(r - l) / (2 * px)) * K, ny = (-(t - b) / (2 * px)) * K, nz = 1;
    const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    const o = (j * S + i) * 4;
    data[o] = (nx * 0.5 + 0.5) * 255; data[o + 1] = (ny * 0.5 + 0.5) * 255; data[o + 2] = (nz * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  creaseMaps.set(variant, tex);
  return tex;
}

export function paperMaterial(map: THREE.Texture, normalMap: THREE.Texture = paperNormalMap(), normalScale = 0.35): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughness: 0.92,
    metalness: 0,
    side: THREE.DoubleSide,
  });
}

export function canvasTexture(c: HTMLCanvasElement, renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}

export function makeRenderer(container: HTMLElement, quality: Quality) {
  const renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 1.5 : 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  const el = renderer.domElement;
  el.style.position = 'absolute';
  el.style.inset = '0';
  el.style.width = '100%';
  el.style.height = '100%';
  el.style.touchAction = 'none';
  container.appendChild(el);
  return renderer;
}

export function makeLights(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;
  pm.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(-2, 3, 5);
  scene.add(key);
}

/** Soft blurred blob used as a contact shadow under floating paper. */
export function shadowBlob(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  return m;
}

/** Visible width/height of the plane at depth z for a perspective camera looking down -Z. */
export function viewSize(cam: THREE.PerspectiveCamera, z = 0) {
  const dist = cam.position.z - z;
  const h = 2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  return { w: h * cam.aspect, h };
}
