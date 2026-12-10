# The Memory Board

A Pinterest-style photo journal: private accounts, pin boards with section moods
(Cute, Travel, Friends, Family, Food, Everyday), five templates, a month-by-month
journey and a print-ready magazine.

Live: https://arshad6789.github.io/memory-board/

## Turn on accounts and photo storage (free, about 5 minutes)

1. Create a free project at https://supabase.com (no card needed).
2. Open **SQL Editor → New query**, paste everything in `setup.sql`, press **Run**.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon / publishable key**.
4. Paste both into `config.js`, commit and push.
5. In **Authentication → URL Configuration**, set **Site URL** to
   `https://arshad6789.github.io/memory-board/` and add the same address under **Redirect URLs**
   (so confirmation and password-reset emails link back here).
6. Optional: under **Authentication → Providers → Email**, turn off **Confirm email**
   if you want people to start without confirming.

The anon key is meant to be public. Row Level Security in `setup.sql` makes every
moment and photo readable and writable only by the account that owns it.

Free-tier notes: 1 GB of photo storage. Photos are resized to 1800px JPEG before upload
(usually 300–600 KB each), so that's roughly 2,000+ photos. Supabase pauses a free
project after a week with no activity; opening the dashboard wakes it.

## Files
- `index.html`, `styles.css`, `app.js` — the site
- `config.js` — your Supabase keys
- `setup.sql` — table, storage bucket and privacy rules
- `vendor/` — supabase-js 2.120.0 (MIT)
