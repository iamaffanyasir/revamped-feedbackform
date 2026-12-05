import type { Answers, DeviceRole, Device, FormField, OrgUsage, Profile, Review, ReviewStatus, Site, SiteSettings, SuperOverview } from './types';

export type LinkStatus = 'live' | 'polling' | 'offline';

export interface ReviewQuery { from?: string; to?: string; search?: string; status?: ReviewStatus | 'all'; limit?: number }

export interface SiteEvents {
  /** A review changed (insert or update). The board decides whether it is a catch. */
  onReview?: (r: Review) => void;
  /** Settings or fields changed in the dashboard. */
  onSettings?: () => void;
  onStatus?: (s: LinkStatus) => void;
}

export interface CreateClientInput { org_name: string; email: string; password: string; plan_expires_at: string | null; max_sites: number }

export interface Backend {
  mode: 'demo' | 'supabase';

  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  changePassword(password: string): Promise<void>;
  /** Signed-in profile with its organisation, or null when signed out. */
  me(): Promise<Profile | null>;

  listSites(): Promise<Site[]>;
  createSite(name: string): Promise<Site>;
  renameSite(id: string, name: string): Promise<void>;
  listDevices(siteId: string): Promise<Device[]>;
  registerDevice(siteId: string, role: DeviceRole, name: string): Promise<string>;
  heartbeat(deviceId: string): Promise<void>;

  loadSettings(siteId: string): Promise<SiteSettings>;
  saveSettings(siteId: string, patch: Partial<SiteSettings>): Promise<void>;
  loadFields(siteId: string): Promise<FormField[]>;
  saveFields(siteId: string, fields: FormField[]): Promise<void>;
  uploadWallpaper(siteId: string, kind: 'tablet' | 'board', file: Blob): Promise<string>;

  submitReview(siteId: string, deviceId: string | null, answers: Answers, paperColor: string): Promise<string>;
  throwReview(id: string): Promise<void>;
  /** Latest reviews that belong on the board, newest first. */
  boardReviews(siteId: string, moderation: 'auto' | 'manual', n: number): Promise<Review[]>;
  listReviews(siteId: string, q: ReviewQuery): Promise<Review[]>;
  setReviewStatus(id: string, status: ReviewStatus): Promise<void>;
  deleteReview(id: string): Promise<void>;

  subscribe(siteId: string, ev: SiteEvents): () => void;

  // Super-admin only
  listOrgs(): Promise<OrgUsage[]>;
  createClient(input: CreateClientInput): Promise<void>;
  setClientStatus(orgId: string, patch: { active?: boolean; plan_expires_at?: string | null; max_sites?: number }): Promise<void>;
  resetPassword(userId: string, password: string): Promise<void>;
  /** Everything the super-admin dashboard shows: clients, their sites, devices and usage. */
  superOverview(): Promise<SuperOverview>;
  renameClient(orgId: string, name: string): Promise<void>;
}

export const orgIsActive = (p: Profile | null) => {
  if (!p) return false;
  if (p.role === 'superadmin') return true;
  const o = p.org;
  if (!o || !o.active) return false;
  return !o.plan_expires_at || new Date(o.plan_expires_at).getTime() > Date.now();
};

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let instance: Promise<Backend> | null = null;
export function getBackend(): Promise<Backend> {
  if (!instance) {
    instance = url && key
      ? import('./supabaseBackend').then((m) => m.createSupabaseBackend(url, key))
      : import('./demoBackend').then((m) => m.createDemoBackend());
  }
  return instance;
}
