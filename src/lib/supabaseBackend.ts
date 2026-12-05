import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Backend, SiteEvents } from './backend';
import { defaultSettings } from './defaults';
import type { Device, FormField, OrgUsage, Profile, Review, Site, SiteSettings, SuperOverview } from './types';

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: { params: { eventsPerSecond: 10 } },
  });

  async function invoke(name: string, body: Record<string, unknown>) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      // FunctionsHttpError hides the JSON body behind error.context
      const ctx = (error as { context?: Response }).context;
      const msg = ctx ? await ctx.json().then((j: { error?: string }) => j.error).catch(() => null) : null;
      throw new Error(msg ?? error.message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  return {
    mode: 'supabase',

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message);
    },
    async signOut() { await sb.auth.signOut(); },
    async changePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw new Error(error.message);
    },
    async me() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const p = check(await sb.from('profiles').select('id, org_id, role, full_name, org:organizations(*)').eq('id', user.id).maybeSingle());
      if (!p) return null;
      return { ...(p as unknown as Profile), email: user.email };
    },

    async listSites() { return check(await sb.from('sites').select('*').order('name')) as Site[]; },
    async createSite(name) {
      const me = await this.me();
      if (!me?.org_id) throw new Error('No organisation');
      return check(await sb.from('sites').insert({ name, org_id: me.org_id }).select().single()) as Site;
    },
    async renameSite(id, name) { check(await sb.from('sites').update({ name }).eq('id', id)); },
    async listDevices(siteId) { return check(await sb.from('devices').select('*').eq('site_id', siteId).order('role')) as Device[]; },
    async registerDevice(site_id, role, name) {
      const row = check(await sb.from('devices').insert({ site_id, role, name, last_seen_at: new Date().toISOString() }).select('id').single());
      return (row as { id: string }).id;
    },
    async heartbeat(id) { await sb.from('devices').update({ last_seen_at: new Date().toISOString() }).eq('id', id); },

    async loadSettings(siteId) {
      const row = check(await sb.from('site_settings').select('*').eq('site_id', siteId).maybeSingle());
      return { ...defaultSettings(siteId), ...(row ?? {}) } as SiteSettings;
    },
    async saveSettings(siteId, patch) {
      check(await sb.from('site_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('site_id', siteId));
    },
    async loadFields(siteId) {
      return check(await sb.from('form_fields').select('*').eq('site_id', siteId).order('sort_order')) as FormField[];
    },
    async saveFields(siteId, fields) {
      const existing = check(await sb.from('form_fields').select('id').eq('site_id', siteId)) as { id: string }[];
      const keep = new Set(fields.map((f) => f.id));
      const gone = existing.map((e) => e.id).filter((id) => !keep.has(id));
      if (gone.length) check(await sb.from('form_fields').delete().in('id', gone));
      if (fields.length) check(await sb.from('form_fields').upsert(fields.map((f, i) => ({ ...f, site_id: siteId, sort_order: i }))));
      // Fields are not in the realtime publication; bumping settings tells kiosks to reload them.
      await this.saveSettings(siteId, {});
    },
    async uploadWallpaper(siteId, kind, file) {
      const site = check(await sb.from('sites').select('org_id').eq('id', siteId).single()) as { org_id: string };
      const path = `${site.org_id}/${siteId}/${kind}.jpg`;
      check(await sb.storage.from('wallpapers').upload(path, file, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' }));
      return `${sb.storage.from('wallpapers').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    },

    async submitReview(site_id, device_id, answers, paper_color) {
      const row = check(await sb.from('reviews').insert({ site_id, device_id, answers, paper_color, status: 'submitted' }).select('id').single());
      return (row as { id: string }).id;
    },
    async throwReview(id) {
      check(await sb.from('reviews').update({ status: 'thrown', thrown_at: new Date().toISOString() }).eq('id', id).eq('status', 'submitted'));
    },
    async boardReviews(siteId, moderation, n) {
      const statuses = moderation === 'manual' ? ['approved'] : ['thrown', 'approved'];
      return check(await sb.from('reviews').select('*').eq('site_id', siteId).in('status', statuses)
        .order('thrown_at', { ascending: false, nullsFirst: false }).limit(n)) as Review[];
    },
    async listReviews(siteId, q) {
      let query = sb.from('reviews').select('*').eq('site_id', siteId).order('created_at', { ascending: false }).limit(q.limit ?? 5000);
      if (q.status && q.status !== 'all') query = query.eq('status', q.status);
      if (q.from) query = query.gte('created_at', q.from);
      if (q.to) query = query.lte('created_at', q.to);
      let rows = check(await query) as Review[];
      const s = q.search?.trim().toLowerCase();
      if (s) rows = rows.filter((r) => JSON.stringify(r.answers).toLowerCase().includes(s));
      return rows;
    },
    async setReviewStatus(id, status) { check(await sb.from('reviews').update({ status }).eq('id', id)); },
    async deleteReview(id) { check(await sb.from('reviews').delete().eq('id', id)); },

    subscribe(siteId, ev: SiteEvents) {
      const ch = sb.channel(`site-${siteId}-${Math.random().toString(36).slice(2, 8)}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reviews', filter: `site_id=eq.${siteId}` }, (p) => ev.onReview?.(p.new as Review))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'reviews', filter: `site_id=eq.${siteId}` }, (p) => ev.onReview?.(p.new as Review))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings', filter: `site_id=eq.${siteId}` }, () => ev.onSettings?.())
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') ev.onStatus?.('live');
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') ev.onStatus?.(navigator.onLine ? 'polling' : 'offline');
        });
      return () => { sb.removeChannel(ch); };
    },

    async listOrgs() {
      return check(await sb.rpc('org_usage')) as OrgUsage[];
    },
    async createClient(input) { await invoke('create-client', { ...input }); },
    async setClientStatus(orgId, patch) { await invoke('set-client-status', { action: 'status', org_id: orgId, ...patch }); },
    async resetPassword(userId, password) { await invoke('set-client-status', { action: 'password', user_id: userId, password }); },
    async superOverview() {
      const { data, error } = await sb.rpc('super_overview');
      if (error) throw new Error(/super_overview/.test(error.message) ? 'Run supabase/migrations/0003_super_dashboard.sql in the SQL editor to turn on the dashboard.' : error.message);
      return data as SuperOverview;
    },
    async renameClient(orgId, name) { check(await sb.from('organizations').update({ name }).eq('id', orgId)); },
  };
}
