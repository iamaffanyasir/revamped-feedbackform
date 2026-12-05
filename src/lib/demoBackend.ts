// Demo backend: everything lives in this browser's localStorage, and tabs talk through
// BroadcastChannel. Open /kiosk and /board in two tabs (or windows) to see the full flow
// without a Supabase project.
import type { Backend, ReviewQuery, SiteEvents } from './backend';
import { defaultFields, defaultSettings } from './defaults';
import type { Device, FormField, Organization, Profile, Review, Site, SiteSettings } from './types';
import { randomPastel, uid } from './util';

interface DB {
  orgs: Organization[];
  users: { id: string; email: string; password: string; org_id: string | null; role: 'superadmin' | 'owner'; full_name: string }[];
  sites: Site[];
  devices: Device[];
  settings: SiteSettings[];
  fields: FormField[];
  reviews: Review[];
}

const KEY = 'pt.demo.db.v1';
const SESSION = 'pt.demo.session';
const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pt-demo') : null;

function seed(): DB {
  const org: Organization = { id: uid(), name: 'Demo Café', active: true, plan_expires_at: null, max_sites: 3, created_at: new Date().toISOString() };
  const site: Site = { id: uid(), org_id: org.id, name: 'Main counter', pair_code: '482913' };
  const fields = defaultFields(site.id).map((f) => ({ ...f, id: uid() }));
  const samples: [string, number, string][] = [
    ['Aisha', 5, 'Best cold coffee in town. The paper toss thing is genius!'],
    ['Rohan', 4, 'Lovely staff and super quick service.'],
    ['Meera', 5, 'Came for the croissants, stayed for the vibes'],
    ['Kabir', 5, 'My kids made me write three of these.'],
    ['Zoya', 4, 'Cozy corner seats, great music.'],
  ];
  const now = Date.now();
  const reviews: Review[] = samples.map(([name, rating, review], i) => ({
    id: uid(), site_id: site.id, device_id: null, answers: { name, rating, review },
    paper_color: randomPastel(), status: 'thrown',
    created_at: new Date(now - (i + 1) * 3600e3).toISOString(), thrown_at: new Date(now - (i + 1) * 3600e3).toISOString(),
  }));
  return {
    orgs: [org],
    users: [
      { id: uid(), email: 'owner@demo.test', password: 'demo', org_id: org.id, role: 'owner', full_name: 'Demo Owner' },
      { id: uid(), email: 'admin@demo.test', password: 'demo', org_id: null, role: 'superadmin', full_name: 'Super Admin' },
    ],
    sites: [site], devices: [], settings: [defaultSettings(site.id)], fields, reviews,
  };
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch { /* fall through to seed */ }
  const db = seed();
  localStorage.setItem(KEY, JSON.stringify(db));
  return db;
}

type Msg = { type: 'review'; review: Review } | { type: 'settings'; site_id: string };

function mutate<T>(fn: (db: DB) => T, msg?: Msg | Msg[]): T {
  const db = load();
  const out = fn(db);
  localStorage.setItem(KEY, JSON.stringify(db));
  for (const m of ([] as Msg[]).concat(msg ?? [])) { chan?.postMessage(m); local.forEach((l) => l(m)); }
  return out;
}

const local = new Set<(m: Msg) => void>();

export function createDemoBackend(): Backend {
  const session = () => localStorage.getItem(SESSION);
  const user = () => load().users.find((u) => u.id === session());

  const touch = (site_id: string) => mutate((db) => {
    const s = db.settings.find((x) => x.site_id === site_id);
    if (s) s.updated_at = new Date().toISOString();
  }, { type: 'settings', site_id });

  return {
    mode: 'demo',

    async signIn(email, password) {
      const u = load().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!u || u.password !== password) throw new Error('Wrong email or password (demo: owner@demo.test / demo)');
      localStorage.setItem(SESSION, u.id);
    },
    async signOut() { localStorage.removeItem(SESSION); },
    async changePassword(password) { mutate((db) => { const u = db.users.find((x) => x.id === session()); if (u) u.password = password; }); },
    async me() {
      const u = user();
      if (!u) return null;
      const org = load().orgs.find((o) => o.id === u.org_id) ?? null;
      return { id: u.id, org_id: u.org_id, role: u.role, full_name: u.full_name, email: u.email, org } satisfies Profile;
    },

    async listSites() {
      const u = user();
      return load().sites.filter((s) => u?.role === 'superadmin' || s.org_id === u?.org_id);
    },
    async createSite(name) {
      const u = user();
      if (!u?.org_id) throw new Error('No organisation');
      return mutate((db) => {
        const org = db.orgs.find((o) => o.id === u.org_id)!;
        if (db.sites.filter((s) => s.org_id === org.id).length >= org.max_sites) throw new Error(`Your plan allows ${org.max_sites} sites`);
        const site: Site = { id: uid(), org_id: org.id, name, pair_code: String(Math.floor(100000 + Math.random() * 900000)) };
        db.sites.push(site);
        db.settings.push(defaultSettings(site.id));
        db.fields.push(...defaultFields(site.id).map((f) => ({ ...f, id: uid() })));
        return site;
      });
    },
    async renameSite(id, name) { mutate((db) => { const s = db.sites.find((x) => x.id === id); if (s) s.name = name; }); },
    async listDevices(siteId) { return load().devices.filter((d) => d.site_id === siteId); },
    async registerDevice(site_id, role, name) {
      return mutate((db) => {
        const d: Device = { id: uid(), site_id, role, name, last_seen_at: new Date().toISOString() };
        db.devices.push(d);
        return d.id;
      });
    },
    async heartbeat(id) { mutate((db) => { const d = db.devices.find((x) => x.id === id); if (d) d.last_seen_at = new Date().toISOString(); }); },

    async loadSettings(siteId) {
      return load().settings.find((s) => s.site_id === siteId) ?? defaultSettings(siteId);
    },
    async saveSettings(siteId, patch) {
      mutate((db) => {
        const i = db.settings.findIndex((s) => s.site_id === siteId);
        const next = { ...(db.settings[i] ?? defaultSettings(siteId)), ...patch, updated_at: new Date().toISOString() };
        if (i >= 0) db.settings[i] = next; else db.settings.push(next);
      }, { type: 'settings', site_id: siteId });
    },
    async loadFields(siteId) {
      return load().fields.filter((f) => f.site_id === siteId).sort((a, b) => a.sort_order - b.sort_order);
    },
    async saveFields(siteId, fields) {
      mutate((db) => { db.fields = db.fields.filter((f) => f.site_id !== siteId).concat(fields.map((f, i) => ({ ...f, site_id: siteId, sort_order: i }))); });
      await touch(siteId);
    },
    async uploadWallpaper(_siteId, _kind, file) {
      // Demo mode keeps the (already resized) image inline as a data URL.
      return new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result as string);
        r.onerror = () => rej(r.error);
        r.readAsDataURL(file);
      });
    },

    async submitReview(site_id, device_id, answers, paper_color) {
      const review: Review = { id: uid(), site_id, device_id, answers, paper_color, status: 'submitted', created_at: new Date().toISOString(), thrown_at: null };
      mutate((db) => { db.reviews.push(review); }, { type: 'review', review });
      return review.id;
    },
    async throwReview(id) {
      let r: Review | undefined;
      mutate((db) => {
        r = db.reviews.find((x) => x.id === id);
        if (r && r.status === 'submitted') { r.status = 'thrown'; r.thrown_at = new Date().toISOString(); }
      });
      if (r) { const m: Msg = { type: 'review', review: r }; chan?.postMessage(m); local.forEach((l) => l(m)); }
    },
    async boardReviews(siteId, moderation, n) {
      const ok = moderation === 'manual' ? ['approved'] : ['thrown', 'approved'];
      return load().reviews
        .filter((r) => r.site_id === siteId && ok.includes(r.status))
        .sort((a, b) => (b.thrown_at ?? b.created_at).localeCompare(a.thrown_at ?? a.created_at))
        .slice(0, n);
    },
    async listReviews(siteId, q: ReviewQuery) {
      const s = q.search?.trim().toLowerCase();
      return load().reviews
        .filter((r) => r.site_id === siteId)
        .filter((r) => !q.status || q.status === 'all' || r.status === q.status)
        .filter((r) => !q.from || r.created_at >= q.from)
        .filter((r) => !q.to || r.created_at <= q.to)
        .filter((r) => !s || JSON.stringify(r.answers).toLowerCase().includes(s))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, q.limit ?? 5000);
    },
    async setReviewStatus(id, status) {
      let r: Review | undefined;
      mutate((db) => { r = db.reviews.find((x) => x.id === id); if (r) r.status = status; });
      if (r) { const m: Msg = { type: 'review', review: r }; chan?.postMessage(m); local.forEach((l) => l(m)); }
    },
    async deleteReview(id) {
      let r: Review | undefined;
      mutate((db) => { r = db.reviews.find((x) => x.id === id); db.reviews = db.reviews.filter((x) => x.id !== id); });
      if (r) { const m: Msg = { type: 'review', review: { ...r, status: 'hidden' } }; chan?.postMessage(m); local.forEach((l) => l(m)); }
    },

    subscribe(siteId, ev: SiteEvents) {
      const handle = (m: Msg) => {
        if (m.type === 'review' && m.review.site_id === siteId) ev.onReview?.(m.review);
        if (m.type === 'settings' && m.site_id === siteId) ev.onSettings?.();
      };
      const onMsg = (e: MessageEvent<Msg>) => handle(e.data);
      chan?.addEventListener('message', onMsg);
      local.add(handle);
      queueMicrotask(() => ev.onStatus?.(chan ? 'live' : 'polling'));
      return () => { chan?.removeEventListener('message', onMsg); local.delete(handle); };
    },

    async listOrgs() {
      const db = load();
      const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
      return db.orgs.map((org) => {
        const siteIds = db.sites.filter((s) => s.org_id === org.id).map((s) => s.id);
        const revs = db.reviews.filter((r) => siteIds.includes(r.site_id));
        const owner = db.users.find((u) => u.org_id === org.id && u.role === 'owner');
        return {
          org, owner_email: owner?.email ?? null, owner_id: owner?.id ?? null, sites: siteIds.length,
          reviews_this_month: revs.filter((r) => new Date(r.created_at) >= month).length,
          last_activity: revs.map((r) => r.created_at).sort().pop() ?? null,
        };
      });
    },
    async createClient(input) {
      mutate((db) => {
        if (db.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) throw new Error('That email already has a login');
        const org: Organization = { id: uid(), name: input.org_name, active: true, plan_expires_at: input.plan_expires_at, max_sites: input.max_sites, created_at: new Date().toISOString() };
        const site: Site = { id: uid(), org_id: org.id, name: 'Main site', pair_code: String(Math.floor(100000 + Math.random() * 900000)) };
        db.orgs.push(org);
        db.users.push({ id: uid(), email: input.email, password: input.password, org_id: org.id, role: 'owner', full_name: input.org_name });
        db.sites.push(site);
        db.settings.push(defaultSettings(site.id));
        db.fields.push(...defaultFields(site.id).map((f) => ({ ...f, id: uid() })));
      });
    },
    async setClientStatus(orgId, patch) {
      mutate((db) => { const o = db.orgs.find((x) => x.id === orgId); if (o) Object.assign(o, patch); },
        load().sites.filter((s) => s.org_id === orgId).map((s) => ({ type: 'settings' as const, site_id: s.id })));
    },
    async resetPassword(userId, password) { mutate((db) => { const u = db.users.find((x) => x.id === userId); if (u) u.password = password; }); },
    async renameClient(orgId, name) { mutate((db) => { const o = db.orgs.find((x) => x.id === orgId); if (o) o.name = name; }); },
    async superOverview() {
      const db = load();
      const now = Date.now(), DAY = 86_400_000;
      const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 29);
      const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
      const t = (s: string | null) => (s ? new Date(s).getTime() : 0);
      const dayIdx = (s: string) => Math.floor((t(s) - start.getTime()) / DAY);
      const latest = (...xs: (string | null | undefined)[]) => xs.filter(Boolean).sort().pop() ?? null;
      const online = (d: Device) => !!d.last_seen_at && now - t(d.last_seen_at) < 11 * 60_000;
      const daily = Array.from({ length: 30 }, (_, i) => ({ day: new Date(start.getTime() + i * DAY).toISOString().slice(0, 10), reviews: 0 }));
      for (const r of db.reviews) { const i = dayIdx(r.created_at); if (i >= 0 && i < 30) daily[i].reviews++; }
      const clients = db.orgs.map((org) => {
        const site_list = db.sites.filter((s) => s.org_id === org.id).map((s) => {
          const revs = db.reviews.filter((r) => r.site_id === s.id);
          const devs = db.devices.filter((d) => d.site_id === s.id);
          return {
            id: s.id, name: s.name, created_at: (s as Site & { created_at?: string }).created_at ?? null,
            reviews_total: revs.length, reviews_30d: revs.filter((r) => now - t(r.created_at) < 30 * DAY).length,
            devices: devs.length, devices_online: devs.filter(online).length,
            last_activity: latest(...revs.map((r) => r.created_at), ...devs.map((d) => d.last_seen_at)),
          };
        });
        const ids = new Set(site_list.map((s) => s.id));
        const revs = db.reviews.filter((r) => ids.has(r.site_id));
        const owner = db.users.find((u) => u.org_id === org.id && u.role === 'owner');
        const d = Array<number>(30).fill(0);
        for (const r of revs) { const i = dayIdx(r.created_at); if (i >= 0 && i < 30) d[i]++; }
        return {
          org, owner_email: owner?.email ?? null, owner_id: owner?.id ?? null, owner_last_sign_in: null,
          sites: site_list.length, site_list,
          devices: site_list.reduce((a, s) => a + s.devices, 0), devices_online: site_list.reduce((a, s) => a + s.devices_online, 0),
          reviews_total: revs.length,
          reviews_30d: revs.filter((r) => now - t(r.created_at) < 30 * DAY).length,
          reviews_prev_30d: revs.filter((r) => now - t(r.created_at) >= 30 * DAY && now - t(r.created_at) < 60 * DAY).length,
          reviews_this_month: revs.filter((r) => t(r.created_at) >= month.getTime()).length,
          last_activity: latest(...site_list.map((s) => s.last_activity)),
          daily: d,
        };
      });
      return { generated_at: new Date().toISOString(), daily, clients };
    },
  };
}
