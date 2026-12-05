// Shared by the super-admin Edge Functions: CORS, and a check that the caller is a superadmin.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Returns a service-role client if the caller's JWT belongs to a superadmin, else a 403 response. */
export async function requireSuperadmin(req: Request): Promise<SupabaseClient | Response> {
  const url = Deno.env.get('SUPABASE_URL')!;
  // The service-role key lives only in Supabase's function secrets, never in the frontend.
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Not signed in' }, 401);
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: u, error } = await admin.auth.getUser(token);
  if (error || !u.user) return json({ error: 'Not signed in' }, 401);
  const { data: p } = await admin.from('profiles').select('role').eq('id', u.user.id).maybeSingle();
  if (p?.role !== 'superadmin') return json({ error: 'Only the super-admin can do this' }, 403);
  return admin;
}
