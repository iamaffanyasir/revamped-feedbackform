import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeNoise } from './noise';

export const SHEET_W = 2.1;
export const SHEET_H = 2.97;
export const BALL_R = 0.45;

export type Quality = 'high' | 'low';

const geoCache = new Map<string, THREE.BufferGeometry>();

/**
 * The A4 sheet with one morph target: the crumpled ball.
 * Influence 0 = flat (slightly creased) sheet, 1 = ball. Computed once and shared.
 */
export function paperGeometry(quality: Quality): THREE.BufferGeometry {
  const k = quality;
  const hit = geoCache.get(k);
  if (hit) return hit;
  const [sx, sy] = quality === 'high' ? [96, 136] : [48, 68];
  const g = new THREE.PlaneGeometry(SHEET_W, SHEET_H, sx, sy);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const n = makeNoise(7);
  const n2 = makeNoise(31);

  const ball = new Float32Array(pos.count * 3);
  const rmax = Math.hypot(SHEET_W / 2, SHEET_H / 2);
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    // Idle sheet: a faint crease so it never looks perfectly flat.
    pos.setZ(i, 0.018 * n.fbm(x * 0.9, y * 0.9, 0.5, 3) + 0.006 * (n2.ridged(x * 2.2, y * 2.2, 1.7, 2) - 0.5));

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

  g.morphAttributes.position = [new THREE.BufferAttribute(ball, 3)];
  g.morphAttributes.normal = [tmp.attributes.normal as THREE.BufferAttribute];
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

export function paperMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    normalMap: paperNormalMap(),
    normalScale: new THREE.Vector2(0.35, 0.35),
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
