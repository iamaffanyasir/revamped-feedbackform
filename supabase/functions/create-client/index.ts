// POST { org_name, email, password, plan_expires_at, max_sites }
// Creates the organisation, its owner login, and a first site. Superadmin only.
import { cors, json, requireSuperadmin } from '../_shared/admin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = await requireSuperadmin(req);
  if (admin instanceof Response) return admin;

  const b = await req.json().catch(() => ({}));
  const org_name = String(b.org_name ?? '').trim();
  const email = String(b.email ?? '').trim().toLowerCase();
  const password = String(b.password ?? '');
  const max_sites = Math.max(1, Math.min(100, Number(b.max_sites) || 1));
  const plan_expires_at = b.plan_expires_at ? new Date(b.plan_expires_at).toISOString() : null;
  if (!org_name || !email || password.length < 8) return json({ error: 'Organisation, email and a password of 8+ characters are required' }, 400);

  const { data: org, error: e1 } = await admin.from('organizations').insert({ name: org_name, max_sites, plan_expires_at }).select().single();
  if (e1) return json({ error: e1.message }, 400);

  const { data: created, error: e2 } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { org_id: org.id } });
  if (e2 || !created.user) {
    await admin.from('organizations').delete().eq('id', org.id);
    return json({ error: e2?.message ?? 'Could not create the login' }, 400);
  }

  const { error: e3 } = await admin.from('profiles').insert({ id: created.user.id, org_id: org.id, role: 'owner', full_name: org_name });
  if (e3) {
    await admin.auth.admin.deleteUser(created.user.id);
    await admin.from('organizations').delete().eq('id', org.id);
    return json({ error: e3.message }, 400);
  }

  await admin.from('sites').insert({ org_id: org.id, name: 'Main site' });
  return json({ ok: true, org_id: org.id, user_id: created.user.id });
});
