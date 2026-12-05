-- Paper Toss: schema, row-level security, realtime and storage.
-- Run once in the Supabase SQL editor (or `supabase db push`).

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ tables

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  plan_expires_at timestamptz,
  max_sites int not null default 1 check (max_sites > 0),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  role text not null default 'owner' check (role in ('superadmin', 'owner')),
  full_name text,
  created_at timestamptz not null default now()
);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  pair_code text unique default lpad((floor(random() * 1000000))::int::text, 6, '0'),
  created_at timestamptz not null default now()
);
create index on public.sites(org_id);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  role text not null check (role in ('kiosk', 'board')),
  name text not null default '',
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.devices(site_id);

create table public.site_settings (
  site_id uuid primary key references public.sites(id) on delete cascade,
  heading text not null default 'Tell us how we did',
  subheading text not null default 'Write it, crumple it, toss it!',
  board_title text not null default 'What our guests say',
  thank_you_text text not null default 'Thank you!',
  tablet_bg_mode text not null default 'black' check (tablet_bg_mode in ('image', 'black')),
  tablet_wallpaper_url text,
  board_wallpaper_url text,
  paper_color_mode text not null default 'random' check (paper_color_mode in ('fixed', 'random')),
  paper_color text not null default '#fdf6e3' check (paper_color ~ '^#[0-9a-fA-F]{6}$'),
  board_count int not null default 12 check (board_count between 1 and 30),
  board_layout text not null default 'scatter' check (board_layout in ('grid', 'scatter')),
  moderation text not null default 'auto' check (moderation in ('auto', 'manual')),
  quality text not null default 'high' check (quality in ('high', 'low')),
  exit_pin text not null default '1234' check (exit_pin ~ '^[0-9]{4,8}$'),
  updated_at timestamptz not null default now()
);

create table public.form_fields (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  label text not null,
  type text not null check (type in ('text', 'phone', 'email', 'textarea', 'rating', 'select')),
  required boolean not null default false,
  options text[] not null default '{}',
  sort_order int not null default 0,
  -- The TV must never show contact details.
  show_on_board boolean not null default true check (not (show_on_board and type in ('phone', 'email'))),
  unique (site_id, key)
);
create index on public.form_fields(site_id, sort_order);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  device_id uuid references public.devices(id) on delete set null,
  answers jsonb not null default '{}' check (pg_column_size(answers) < 8000),
  paper_color text not null default '#fdf6e3',
  status text not null default 'submitted' check (status in ('submitted', 'thrown', 'approved', 'hidden')),
  created_at timestamptz not null default now(),
  thrown_at timestamptz
);
create index on public.reviews(site_id, created_at desc);
create index on public.reviews(site_id, status, thrown_at desc);

-- ------------------------------------------------------------------ helpers

create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from profiles where id = auth.uid()
$$;

create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'superadmin' from profiles where id = auth.uid()), false)
$$;

-- An org's devices only work while it is active and not expired.
create or replace function public.org_ok(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organizations where id = o and active and (plan_expires_at is null or plan_expires_at > now()))
$$;

create or replace function public.can_site(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_superadmin()
      or exists (select 1 from sites where id = s and org_id = public.my_org() and public.org_ok(org_id))
$$;

-- New site: default settings and form fields.
create or replace function public.site_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into site_settings(site_id) values (new.id);
  insert into form_fields(site_id, key, label, type, required, sort_order, show_on_board) values
    (new.id, 'name', 'Your name', 'text', true, 0, true),
    (new.id, 'rating', 'Rating', 'rating', true, 1, true),
    (new.id, 'review', 'Your review', 'textarea', true, 2, true),
    (new.id, 'phone', 'Phone (optional)', 'phone', false, 3, false);
  return new;
end $$;
create trigger sites_defaults after insert on public.sites for each row execute function public.site_defaults();

-- Plan limit on sites.
create or replace function public.site_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; cnt int;
begin
  select max_sites into lim from organizations where id = new.org_id;
  select count(*) into cnt from sites where org_id = new.org_id;
  if cnt >= lim then raise exception 'Your plan allows % site(s)', lim; end if;
  return new;
end $$;
create trigger sites_limit before insert on public.sites for each row execute function public.site_limit();

-- Rate limit: at most one new review per site every 5 seconds.
create or replace function public.review_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from reviews where site_id = new.site_id and created_at > now() - interval '5 seconds') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  new.status := 'submitted';
  new.created_at := now();
  new.thrown_at := null;
  return new;
end $$;
create trigger reviews_rate before insert on public.reviews for each row execute function public.review_rate_limit();

-- Kiosk may only move submitted -> thrown; status changes otherwise come from the dashboard (same login).
-- thrown_at is always the server clock.
create or replace function public.review_thrown_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'thrown' and old.status = 'submitted' then new.thrown_at := now(); end if;
  if new.status = 'approved' and new.thrown_at is null then new.thrown_at := now(); end if;
  new.site_id := old.site_id;
  new.answers := old.answers;
  new.created_at := old.created_at;
  return new;
end $$;
create trigger reviews_thrown before update on public.reviews for each row execute function public.review_thrown_at();

-- Super-admin usage overview.
create or replace function public.org_usage()
returns table (org jsonb, owner_email text, owner_id uuid, sites bigint, reviews_this_month bigint, last_activity timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_superadmin() then raise exception 'not allowed'; end if;
  return query
  select to_jsonb(o.*),
         (select u.email::text from profiles p join auth.users u on u.id = p.id where p.org_id = o.id and p.role = 'owner' order by p.created_at limit 1),
         (select p.id from profiles p where p.org_id = o.id and p.role = 'owner' order by p.created_at limit 1),
         (select count(*) from sites s where s.org_id = o.id),
         (select count(*) from reviews r join sites s on s.id = r.site_id where s.org_id = o.id and r.created_at >= date_trunc('month', now())),
         greatest(
           (select max(r.created_at) from reviews r join sites s on s.id = r.site_id where s.org_id = o.id),
           (select max(d.last_seen_at) from devices d join sites s on s.id = d.site_id where s.org_id = o.id))
  from organizations o
  order by o.created_at desc;
end $$;

-- ------------------------------------------------------------------ row-level security

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.sites enable row level security;
alter table public.devices enable row level security;
alter table public.site_settings enable row level security;
alter table public.form_fields enable row level security;
alter table public.reviews enable row level security;

-- Members can read their own org (even when inactive, so the app can say "Subscription inactive").
create policy org_read on public.organizations for select using (id = public.my_org() or public.is_superadmin());
create policy org_admin on public.organizations for all using (public.is_superadmin()) with check (public.is_superadmin());

create policy profile_read on public.profiles for select using (id = auth.uid() or public.is_superadmin());

create policy sites_read on public.sites for select using ((org_id = public.my_org() and public.org_ok(org_id)) or public.is_superadmin());
create policy sites_insert on public.sites for insert with check ((org_id = public.my_org() and public.org_ok(org_id)) or public.is_superadmin());
create policy sites_update on public.sites for update using ((org_id = public.my_org() and public.org_ok(org_id)) or public.is_superadmin())
  with check ((org_id = public.my_org() and public.org_ok(org_id)) or public.is_superadmin());

create policy devices_all on public.devices for all using (public.can_site(site_id)) with check (public.can_site(site_id));
create policy settings_all on public.site_settings for all using (public.can_site(site_id)) with check (public.can_site(site_id));
create policy fields_all on public.form_fields for all using (public.can_site(site_id)) with check (public.can_site(site_id));
create policy reviews_all on public.reviews for all using (public.can_site(site_id)) with check (public.can_site(site_id));

-- ------------------------------------------------------------------ realtime

alter publication supabase_realtime add table public.reviews, public.site_settings;

-- ------------------------------------------------------------------ storage: wallpapers/{org_id}/{site_id}/{tablet|board}.jpg

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wallpapers', 'wallpapers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy wallpapers_write on storage.objects for insert to authenticated
  with check (bucket_id = 'wallpapers' and ((storage.foldername(name))[1] = public.my_org()::text and public.org_ok(public.my_org()) or public.is_superadmin()));
create policy wallpapers_update on storage.objects for update to authenticated
  using (bucket_id = 'wallpapers' and ((storage.foldername(name))[1] = public.my_org()::text or public.is_superadmin()));
create policy wallpapers_delete on storage.objects for delete to authenticated
  using (bucket_id = 'wallpapers' and ((storage.foldername(name))[1] = public.my_org()::text or public.is_superadmin()));
create policy wallpapers_read on storage.objects for select to authenticated
  using (bucket_id = 'wallpapers' and ((storage.foldername(name))[1] = public.my_org()::text or public.is_superadmin()));

-- ------------------------------------------------------------------ API grants
-- Newer Supabase projects don't grant API roles access to tables made in SQL.
-- Row-level security above still decides which rows each user sees.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
