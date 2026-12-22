# TurboDB

Database and player accounts for TurboWarp projects.

- `turbodb.js`: TurboWarp extension. In TurboWarp: Extensions → Add extension → Custom → `https://turbodb-web.vercel.app/turbodb.js`
- `embed.html`: login panel that runs inside the game's iframe
- `index.html`, `app.css`: project dashboard (projects, records, players, plans)
- `config.js`: public Supabase URL and publishable key only (safe in the browser; data is protected by Row Level Security)
- `vercel.json`: CORS header so TurboWarp can load the extension

The backend (Supabase Edge Functions and database schema) is not in this repository yet.

## Privacy
- The game never sees a player's password; sign-in goes through Supabase Auth.
- Stored: project keys, records (key, value, player name), sign-in emails and display names, plan and usage counters.
- Project owners can see the records in their own projects.

## Uptime
Hosted on Vercel and Supabase free tiers. No uptime guarantee.
