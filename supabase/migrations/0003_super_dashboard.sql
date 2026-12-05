-- Super-admin dashboard: one call returns every client with its sites, devices and usage.
-- Safe to run more than once.
create or replace function public.super_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.is_superadmin() then raise exception 'not allowed'; end if;

  with days as (
    select generate_series(current_date - 29, current_date, interval '1 day')::date as day
  ),
  site_stats as (
    select s.id, s.org_id, s.name, s.created_at,
      (select count(*) from reviews r where r.site_id = s.id) as reviews_total,
      (select count(*) from reviews r where r.site_id = s.id and r.created_at >= now() - interval '30 days') as reviews_30d,
      (select count(*) from devices d where d.site_id = s.id) as devices,
      (select count(*) from devices d where d.site_id = s.id and d.last_seen_at > now() - interval '11 minutes') as devices_online,
      greatest(
        (select max(r.created_at) from reviews r where r.site_id = s.id),
        (select max(d.last_seen_at) from devices d where d.site_id = s.id)) as last_activity
    from sites s
  ),
  org_reviews as (
    select s.org_id, r.created_at from reviews r join sites s on s.id = r.site_id
  ),
  clients as (
    select o.created_at as sort_key, jsonb_build_object(
      'org', to_jsonb(o.*),
      'owner_email', ow.email,
      'owner_id', ow.id,
      'owner_last_sign_in', ow.last_sign_in_at,
      'sites', (select count(*) from site_stats ss where ss.org_id = o.id),
      'site_list', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', ss.id, 'name', ss.name, 'created_at', ss.created_at,
          'reviews_total', ss.reviews_total, 'reviews_30d', ss.reviews_30d,
          'devices', ss.devices, 'devices_online', ss.devices_online, 'last_activity', ss.last_activity
        ) order by ss.created_at)
        from site_stats ss where ss.org_id = o.id), '[]'::jsonb),
      'devices', (select coalesce(sum(ss.devices), 0) from site_stats ss where ss.org_id = o.id),
      'devices_online', (select coalesce(sum(ss.devices_online), 0) from site_stats ss where ss.org_id = o.id),
      'reviews_total', (select count(*) from org_reviews x where x.org_id = o.id),
      'reviews_30d', (select count(*) from org_reviews x where x.org_id = o.id and x.created_at >= now() - interval '30 days'),
      'reviews_prev_30d', (select count(*) from org_reviews x where x.org_id = o.id
                             and x.created_at >= now() - interval '60 days' and x.created_at < now() - interval '30 days'),
      'reviews_this_month', (select count(*) from org_reviews x where x.org_id = o.id and x.created_at >= date_trunc('month', now())),
      'last_activity', (select max(ss.last_activity) from site_stats ss where ss.org_id = o.id),
      'daily', (select jsonb_agg((select count(*) from org_reviews x
                                  where x.org_id = o.id and x.created_at >= d.day and x.created_at < d.day + 1) order by d.day)
                from days d)
    ) as c
    from organizations o
    left join lateral (
      select u.id, u.email::text as email, u.last_sign_in_at
      from profiles p join auth.users u on u.id = p.id
      where p.org_id = o.id and p.role = 'owner'
      order by p.created_at limit 1
    ) ow on true
  )
  select jsonb_build_object(
    'generated_at', now(),
    'daily', (select jsonb_agg(jsonb_build_object(
                'day', d.day,
                'reviews', (select count(*) from reviews r where r.created_at >= d.day and r.created_at < d.day + 1)
              ) order by d.day) from days d),
    'clients', coalesce((select jsonb_agg(c order by sort_key desc) from clients), '[]'::jsonb)
  ) into result;

  return result;
end $$;

revoke all on function public.super_overview() from public, anon;
grant execute on function public.super_overview() to authenticated;
