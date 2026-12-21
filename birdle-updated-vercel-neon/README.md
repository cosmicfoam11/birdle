# Birdle

Birdle is a two-player word game for Dad and Karis, designed to open inside a Telegram bot. A shared room runs four rounds of secret trap words, alternating tile picks, five-letter plays, and joint scoring. The browser version uses the same game rooms.

This copy is the latest `birdle-updated` source migrated from Netlify to **Vercel + Neon Postgres** (both free tiers).

## Deploy to Vercel + Neon Postgres

1. **Finish the Neon Postgres table setup**
   - In your Neon project's **SQL Editor** (`birdle` / `production` / `neondb`), run `db/schema.sql` to create the `birdle_rooms` table.
   - Click **Connect** -> enable **Connection pooling** -> copy the full **pooled** `DATABASE_URL`.
2. **Push this project to GitHub (`cosmicfoam11`)**
   - Replace/upload the contents of your Birdle repository with the files in this zip.
3. **Deploy on Vercel**
   - Sign in at [vercel.com](https://vercel.com), click **Add New → Project**, and import your GitHub repo.
   - Vercel automatically detects **TanStack Start** (via `nitro/vite` and `vercel.json`).
   - Under **Environment Variables**, add `DATABASE_URL` with your pooled Neon connection string.
   - Click **Deploy** and copy the live `https://...vercel.app` URL.
4. **Update Telegram BotFather**
   - Open `@BotFather` in Telegram, send `/setmenubutton`, choose your bot, paste the new `https://...vercel.app` URL, and set the label to `Play Birdle`.
