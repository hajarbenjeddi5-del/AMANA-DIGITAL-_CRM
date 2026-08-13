# Local persistence fix

Amana Digital CRM uses Cloudflare D1 and R2 while `npm run dev` is running in the Vinext/Cloudflare Worker environment.

## Where local data lives

- D1 database state: `.wrangler/`
- Local R2 objects (avatars/uploads): `.wrangler/`
- Node-only Drizzle scripts may use `amana.db`; this is **not** the live Worker database used by the browser during `npm run dev`.

## Normal startup

```powershell
npm install
npm run dev
```

For every later restart:

```powershell
# Ctrl+C to stop
npm run dev
```

Never delete `.wrangler` during a normal restart. Doing so deletes the local D1 database and local R2 objects.

## Intentional reset only

The reset command now refuses to run unless you explicitly confirm it:

```powershell
npm run db:reset:local -- --confirm
```

This permanently removes local projects, tasks, clients, calendar events, users, sessions, avatars, and uploaded files.

## Persistence behavior in this build

- Projects/tasks/users are written through `/api/crm` using Drizzle `INSERT`/`UPDATE` queries.
- Calendar events are written through `/api/calendar` to the `meetings` table.
- Profile details are written through `/api/auth/profile` to `users`.
- Avatars are written to local R2/D1 metadata through `/api/avatars` and the canonical `users.avatar_url` field is updated.
- Browser business records are not stored in localStorage. localStorage is only used for the email-notification UI preference.
- Session expiry only signs the user out. Session cleanup never deletes CRM business records.
- Starter business data is seeded only for a genuinely fresh database. Existing installations are never re-seeded on restart.
