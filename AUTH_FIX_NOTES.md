# Authentication and seed crash fix

Fixed from the uploaded project:

- `db/seed.ts`
  - Reads `AMANA_SEED_PASSWORD` from Cloudflare Worker bindings and Node environments.
  - Creates missing `sessions`, `activity_logs`, `meetings`, and `calendar_event_attendees` tables for legacy local databases.
  - Repairs missing columns such as `clients.lead_source`, project budget columns, task tracking columns, and session timestamps.
  - Inserts users, clients, projects, tasks, and meetings one row at a time to stay below D1/SQLite variable limits.
  - Synchronizes the local seeded admin password without resetting production passwords.
- `app/api/auth/login/route.ts`
  - Keeps database initialization before authentication queries.
  - Removes duplicate/hard-coded admin recovery behavior from the route.
  - Preserves rate limiting and non-blocking activity logging.

## Local setup

Create `.env.local` with:

```env
AMANA_SEED_PASSWORD=AmanaSecure2026!
```

PowerShell:

```powershell
npm config set registry https://registry.npmjs.org/
npm install
npm run dev
```

Login:

- Email: `admin@amanadigital.ma`
- Password: the value of `AMANA_SEED_PASSWORD`


## Persistent local D1 data

The Vinext development server runs route handlers in the Cloudflare Worker runtime, so CRM records are stored in the project-local Miniflare/D1 state under `.wrangler/`.

For normal restarts, **do not delete `.wrangler/`**. Deleting it erases the local D1 database, after which `ensureSeeded()` correctly sees an empty database and recreates the starter records.

Normal restart:

```powershell
# Stop the running server with Ctrl+C, then:
npm run dev
```

Only delete `.wrangler/` when you intentionally want a completely fresh local database. Deleting `node_modules/.vite` clears only Vite's cache and does not reset CRM records.
