# Super-admin setup: creating client accounts

This guide turns on the super-admin console at `/super`. Use it to create client logins, set each client's plan expiry and number of sites, turn a client off or back on, and reset a client's password.

Nothing links to `/super` in the app. To open it, type the address yourself, for example `https://your-site.com/super`.

## How it works

| Part | What it does | Where it lives |
|---|---|---|
| `/super` page | The console you use in the browser | `src/super/Super.tsx` |
| `create-client` function | Creates the organisation, the owner's login and a first site | `supabase/functions/create-client` |
| `set-client-status` function | Turns a client on or off, changes the plan, resets a password | `supabase/functions/set-client-status` |
| `super_overview()` database function | Feeds the dashboard: every client with its sites, devices, plan and review analytics | `supabase/migrations/0003_super_dashboard.sql` |
| `org_usage()` database function | Lists clients with their sites, reviews and last activity | `supabase/migrations/0001_init.sql` |
| `profiles.role = 'superadmin'` | Marks your login as the super-admin | the SQL in step 3 |

Creating logins needs Supabase's **service-role key**. The app keeps that key out of the website. It lives only inside the two server functions, and Supabase gives it to them automatically. Never put it in `.env`, in the frontend code or in git.

Both functions first check that the person calling them is signed in as the super-admin. Anyone else gets "Only the super-admin can do this".

---

## Step 1: Install the Supabase CLI and link the project (one time)

Run these in a terminal inside the project folder:

```bash
npx supabase login
npx supabase link --project-ref ddpnzjouohjuzuiilzry
```

- `login` opens your browser so you can sign in to Supabase.
- `link` asks for the **database password**. You can find or reset it under Project Settings → Database.

## Step 2: Deploy the two server functions

```bash
npx supabase functions deploy create-client
npx supabase functions deploy set-client-status
```

Both should then appear in the Supabase dashboard under **Edge Functions**. Deploy them again whenever their code changes.

## Step 3: Create your super-admin login and run the SQL

1. In Supabase, go to **Authentication → Users → Add user → Create new user**. Enter your email and a strong password, and tick **Auto confirm user**.
2. Go to **SQL Editor → New query** and paste the SQL below.
3. Change `you@example.com` on the first line to the email from step 1, then click **Run**.

You can run it more than once. It also adds the paper-font setting if that hasn't been added yet.

```sql
do $$
declare
  admin_email text := 'you@example.com';   -- <<< your super-admin email
  admin_id uuid;
begin
  -- Paper font setting (needed by the form builder's font picker)
  alter table public.site_settings
    add column if not exists form_font text not null default 'caveat';
  alter table public.site_settings drop constraint if exists site_settings_form_font_check;
  alter table public.site_settings add constraint site_settings_form_font_check
    check (form_font in ('caveat','patrick','kalam','indie','marker',
                         'inter','roboto','opensans','lato','poppins','montserrat','lora','playfair'));

  -- Make your login the super-admin. It has no organisation of its own.
  select id into admin_id from auth.users where lower(email) = lower(admin_email);
  if admin_id is null then
    raise exception 'No user with email %. Create it first under Authentication -> Users -> Add user.', admin_email;
  end if;

  insert into public.profiles (id, role, org_id, full_name)
  values (admin_id, 'superadmin', null, 'Super-admin')
  on conflict (id) do update set role = 'superadmin', org_id = null;

  raise notice 'Done: % is now the super-admin.', admin_email;
end $$;

-- Check: this should return one row with role = superadmin
select u.email, p.role
from public.profiles p join auth.users u on u.id = p.id
where p.role = 'superadmin';
```

## Step 3b: Turn on the dashboard analytics

Open **SQL Editor → New query**, paste the whole of [`supabase/migrations/0003_super_dashboard.sql`](supabase/migrations/0003_super_dashboard.sql) and click **Run**. It adds one read-only function, `super_overview()`. The `/super` page uses it for the client list, site and device counts, plan status and review charts. Only the super-admin can call it, and it is safe to run again.

## Step 4: Turn off public sign-ups

In **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**. After that, the only way to create logins is from `/super`.

## Step 5: Create a client

1. Open `https://your-site.com/super` and sign in with the super-admin email and password.
2. In the create form, fill in:
   - **Organisation name**: the client's name, for example "Horizon Tech Summit"
   - **Owner email** and **Temporary password**: the client's login. The password needs at least 8 characters; **Generate** makes one for you.
   - **Plan expiry**: leave it empty for no expiry
   - **Max sites**: how many venues or halls the client may set up
3. Click **Create client**. The client gets its own organisation, an owner login, and a site called "Main site" with the default questions.
4. Send the client the email, the password and the dashboard address (`/admin`). They see only their own organisation.

### Managing clients later (also on `/super`)

| Action | What happens |
|---|---|
| **Disable** | The client can't use the dashboard, and their tablets and TVs show "Subscription inactive" within about 5 minutes. Their data is kept. |
| **Enable** | Everything works again. |
| **Expires / Sites** (edit in the client's row) | Takes effect at once. When the plan expires, the client is blocked automatically, the same as Disable. |
| **Reset password** | Sets a new password for the client's login. Send it to them. |

---

## Troubleshooting

| What you see | Fix |
|---|---|
| `/super` says **Not allowed** | Your login isn't the super-admin. Run the SQL in step 3 with the exact email you signed in with, then sign out and back in. |
| **Function not found** or a network error when creating a client | The functions aren't deployed. Repeat step 2, then check **Edge Functions** in the dashboard. |
| **Invalid JWT** or a 401 error from the function | Your project uses Supabase's newer signing keys. Redeploy without the gateway check. The function still checks the login itself: `npx supabase functions deploy create-client --no-verify-jwt` (and the same for `set-client-status`). |
| **Only the super-admin can do this** | You're signed in as a client login. Sign out and sign in with the super-admin email. |
| **A user with this email address has already been registered** | That email already has a login. Use a different email, or delete the old user under **Authentication → Users**. |
| A function error mentions the **service role** | Go to Project Settings → API Keys and check that the legacy `service_role` key is still enabled. Supabase passes it to the functions automatically. |
| Saving settings fails after picking a font | The font setting is missing. Run the SQL in step 3. |

To see a function's detailed errors, open **Edge Functions → create-client → Logs** in the Supabase dashboard.

## Security notes

- The service-role key never leaves Supabase, so don't copy it anywhere.
- Keep only one super-admin login, and give it a strong, unique password.
- `/super` is hidden but not secret. Its security comes from the role check in the database and in the functions, not from the address being unknown.
