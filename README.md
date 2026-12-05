# Paper Toss — feedback kiosk

Guests write a review on a 3D sheet of paper on a tablet, crumple it into a ball and flick it off the screen. The TV catches it, unfolds it and pins it to a board of the latest reviews.

One Vite + React + TypeScript build serves four apps:

| Route | Device | What it does |
|---|---|---|
| `/kiosk` | Tablet, full screen | Form on the paper → Send → crumple → float/drag → flick up |
| `/board` | TV, full screen | Ball drops in, bounces, unfolds, holds 4 s, pins to slot 1; oldest card crumples away |
| `/admin` | Client | Appearance (wallpapers, paper colour, quality, live preview), form builder, text, board size/layout/moderation, reviews (approve/hide/delete), CSV/XLSX export, sites & devices, password |
| `/super` | You only | Create client logins, plan expiry, max sites, disable/enable, reset passwords, usage |

## Run it now (demo mode)

```bash
npm install
npm run dev
```

With no Supabase keys the app runs in **demo mode**: data lives in the browser and tabs talk over `BroadcastChannel`. Open `/kiosk` and `/board` in two windows of the same browser and throw a review across.

- Client login: `owner@demo.test` / `demo`
- Super-admin: `admin@demo.test` / `demo`

## Connect Supabase

1. Create a Supabase project. In **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**.
2. Run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) in the SQL editor. It creates the 7 tables, RLS policies, the per-site rate limit, Realtime on `reviews` and `site_settings`, and the public `wallpapers` bucket.
3. Deploy the Edge Functions (the service-role key stays in Supabase's secrets):
   ```bash
   supabase functions deploy create-client
   supabase functions deploy set-client-status
   ```
4. Create your own user in **Authentication → Users**, then make it the super-admin (full walkthrough: [SUPER-ADMIN-SETUP.md](SUPER-ADMIN-SETUP.md)):
   ```sql
   insert into profiles (id, role, full_name) values ('<your auth user id>', 'superadmin', 'Me');
   ```
5. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the anon key, never the service-role key).
6. `npm run build` and upload `dist/` to any static HTTPS host. `vercel.json` (Vercel) and `public/.htaccess` (Apache) send every route to `index.html`.

## Install on the devices

| Device | How |
|---|---|
| Android tablet | Fully Kiosk Browser → `https://your-host/kiosk` (start on boot, hide system bars). Free option: install the PWA and use screen pinning. |
| iPad | Safari → Add to Home Screen, then Guided Access. |
| Android TV / Google TV box | Fully Kiosk Browser → `/board`. Check WebGL performance first; set Quality to Low in the dashboard if it stutters. |
| Mini PC on the TV | `chrome --kiosk --autoplay-policy=no-user-gesture-required https://your-host/board` |

First run on each device: sign in with the client's login and pick the site. **Staff menu:** tap the top-left corner 5 times quickly, then enter the PIN (default `1234`, set under Dashboard → Board).

## How it works

- **Live link:** the kiosk inserts the review on **Send** (`submitted`), then sets it to `thrown` on the flick. The board listens to Postgres Changes for its site and also polls every 10 s and on reconnect, so a dropped socket never loses a review. A green or amber dot in the TV's corner shows live or polling.
- **Offline:** a review that can't be saved is queued in the browser and uploaded when the network is back. A service worker caches the app shell.
- **Moderation:** in *Automatic* mode, thrown reviews go straight to the TV. In *Approve first* mode, only approved ones do. Hidden or deleted reviews leave the board.
- **Privacy:** phone and email fields can never be shown on the TV (enforced in the UI, the board renderer and a database check). The kiosk asks for consent when contact details are given.

## Code map

```
src/
  app/        Home, Kiosk, Board, Gate (sign-in + site setup), Login, ExitMenu, useSite
  scenes/     paper.ts (sheet geometry + crumple morph, normal map), KioskScene, BoardScene, drawPaper, noise
  lib/        backend.ts (interface) → demoBackend.ts | supabaseBackend.ts, device.ts (queue, wake lock),
              sound.ts (synthesised crumple/whoosh), export.ts, defaults.ts, types.ts
  admin/      dashboard pages
  super/      super-admin console
supabase/
  migrations/ 0001_init.sql
  functions/  create-client, set-client-status
```

Everything visual is generated in code: the crumple is a morph target computed at load, and the paper normal map and the sounds are synthesised. There are no textures or audio files to license.
