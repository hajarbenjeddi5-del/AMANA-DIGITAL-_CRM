# v25 — Login CPU + Calendar reliability fix

## Login
- Removed expensive production schema/bootstrap seeding from hot authentication/session paths.
- New and changed passwords now use PBKDF2-SHA256 through Web Crypto instead of CPU-heavy JavaScript bcrypt.
- Existing bcrypt seed accounts can authenticate once using `AMANA_SEED_PASSWORD`; that account is upgraded to PBKDF2 immediately after successful login.
- New staff temporary passwords are created directly with the Worker-friendly PBKDF2 format.

## Calendar
- Production calendar requests no longer run schema/bootstrap seeding before every request.
- Meetings/events continue to be merged with task and project deadlines.
- Calendar refreshes use `Promise.allSettled`, so a storage/statistics failure cannot block calendar synchronization.
- Recently created calendar events are merged with fresh server data instead of being erased by a stale refresh.

## Storage CPU
- `/api/storage` now uses SQL aggregate SUM queries for actual stored object/attachment bytes instead of loading and JSON-serializing most CRM tables.

## One-time production auth setup
Legacy bcrypt seed accounts need the same `AMANA_SEED_PASSWORD` available as a Cloudflare Worker secret for their first upgraded login. From PowerShell in the project root run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\sync-auth-secret.ps1
```

The script reads the existing private `.env.local` and sends the value to Wrangler without printing it.
