# Memory Hub

A Pinterest-style photo journal: private accounts, pin boards with section moods
(Cute, Travel, Friends, Family, Food, Everyday), five templates, a month-by-month
journey and a print-ready magazine.

Live: https://arshad6789.github.io/memory-hub/

## Turn on accounts and photo storage (free, about 5 minutes)

1. Create a free project at https://supabase.com (no card needed).
2. Open **SQL Editor → New query**, paste everything in `setup.sql`, press **Run**.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon / publishable key**.
4. Paste both into `config.js`, commit and push.
5. In **Authentication → URL Configuration**, set **Site URL** to
   `https://arshad6789.github.io/memory-hub/` and add the same address under **Redirect URLs**
   (so confirmation and password-reset emails link back here).
6. Optional: under **Authentication → Providers → Email**, turn off **Confirm email**
   if you want people to start without confirming.

7. In GitHub, open the repo's **Actions** tab, choose **Keep Memory Hub awake** and press
   **Run workflow** once to check it works (it then runs by itself every 3 days).

The anon key is meant to be public. Row Level Security in `setup.sql` makes every
moment and photo readable and writable only by the account that owns it.

## Who can see the photos

- Photos are **never stored in this GitHub repo**. They go to a private Supabase bucket.
- Each photo sits in a folder named after its owner's account id, and the storage rules in
  `setup.sql` only let that signed-in account read, add or delete files there. The same
  goes for the moments table. Anyone else, signed in or not, gets nothing.
- The page shows photos through links that expire after 1 hour and are made only for the
  signed-in owner, so a copied link stops working soon after.
- Anyone can create their own account, but an account only ever sees its own board.
  To close sign-ups (invite only), turn off **Allow new users to sign up** under
  Authentication → Sign In / Providers, and add people from Authentication → Users.

## If nobody opens the site for weeks or months

- Supabase pauses free projects after about a week of low activity. The
  **Keep Memory Hub awake** GitHub Action (`.github/workflows/keep-alive.yml`) writes a
  tiny heartbeat to the database every 3 days so it keeps seeing activity, and switches
  itself back on so GitHub doesn't disable the schedule after 60 quiet days.
- If a run ever fails, GitHub emails you. Open the Supabase dashboard and press
  **Resume project**. Paused projects keep their data and can be resumed from the dashboard
  for a long time (90 days to a year, depending on Supabase's current policy).
- **Download all my photos** (in the "You" menu) saves every photo with its title, note,
  place and date into one zip. The board reminds you if there's been no backup in 45 days.
  With a recent zip, nothing is lost even if the Supabase project were ever deleted.

## Videos and the story view

- Videos (MP4, MOV, WebM) up to 50 MB each, the free plan's per-file limit. Phones usually
  convert iPhone videos to a compatible format when picking them. A frame from the video
  becomes its picture on the board, in the story and in the magazine.
- Videos play silently and on loop only while they're on screen, and load only when
  they're about to be seen. Tapping one opens it with sound.
- Journey → Story: the photo or video stays on screen while the writing scrolls past
  it, and the page takes on each moment's section style. Journey → Grid shows the chapters as boards.

## Share links

- "Share this journey" (Journey), the share button on the board, or "Share" on any moment.
- Pick what to share (everything, one section or one moment), who it's for, and how long the
  link works. Memory Hub writes a title, opening line and last line for it (tap "Shuffle words"
  for new ones), and the link itself carries the title, e.g. `#share/a-little-journey-for-you-Xk3…`.
- The link opens a no-login scrolling story of just those moments. Photos and videos are served
  through the `share` Edge Function (`supabase/functions/share`) with links that expire after 2 hours,
  and only while the share is on and not expired. Turn links off or on from the "You" menu,
  which also shows how many times each was opened.

## Free-tier notes

1 GB of storage in total. Photos are small; videos are not: a 1-minute phone video is often 30–50 MB, so keep clips short. Photos are resized to 1800px JPEG before upload
(usually 300–600 KB each), so that's roughly 2,000+ photos. Supabase pauses a free
project after a week with no activity; opening the dashboard wakes it.

## Files
- `index.html`, `styles.css`, `app.js` — the site
- `config.js` — your Supabase keys
- `setup.sql` — table, storage bucket and privacy rules
- `vendor/` — supabase-js 2.120.0 (MIT)
