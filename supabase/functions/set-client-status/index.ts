// POST { action: 'status', org_id, active?, plan_expires_at?, max_sites? }
//   Enables/disables a client or changes its plan.
// POST { action: 'password', user_id, password }
//   Resets a client's password. Superadmin only.
import { cors, json, requireSuperadmin } from '../_shared/admin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = await requireSuperadmin(req);
  if (admin instanceof Response) return admin;
  const b = await req.json().catch(() => ({}));

  if (b.action === 'password') {
    const password = String(b.password ?? '');
    if (!b.user_id || password.length < 8) return json({ error: 'A password of 8+ characters is required' }, 400);
    const { data: p } = await admin.from('profiles').select('role').eq('id', b.user_id).maybeSingle();
    if (!p || p.role === 'superadmin') return json({ error: 'Not a client login' }, 400);
    const { error } = await admin.auth.admin.updateUserById(b.user_id, { password });
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }

  if (b.action === 'status') {
    if (!b.org_id) return json({ error: 'org_id is required' }, 400);
    const patch: Record<string, unknown> = {};
    if (typeof b.active === 'boolean') patch.active = b.active;
    if ('plan_expires_at' in b) patch.plan_expires_at = b.plan_expires_at ? new Date(b.plan_expires_at).toISOString() : null;
    if (b.max_sites !== undefined) patch.max_sites = Math.max(1, Math.min(100, Number(b.max_sites) || 1));
    const { error } = await admin.from('organizations').update(patch).eq('id', b.org_id);
    if (error) return json({ error: error.message }, 400);

    // Row-level security stops an inactive client's data at once; kiosks and boards re-check
    // their status every 5 minutes and then show "Subscription inactive".
    return json({ ok: true });
  }
  return json({ error: 'Unknown action' }, 400);
});
