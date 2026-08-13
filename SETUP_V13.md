# Amana Digital CRM v13 setup

## Install
```powershell
npm install
```
`package-lock.json` is intentionally regenerated because v13 upgrades Vinext to 1.0.0-beta.5 / @vinext/cloudflare 1.0.0-beta.5.

## Local development
```powershell
npm run dev:vinext
```
Default local URL: http://localhost:3001

## Build
```powershell
npm run build:vinext
```

## Database
The application `ensureSeeded()` adds the new direct-message columns automatically for legacy databases.
For managed migrations you can also run:
```powershell
npm run db:migrate
```
Migration: `drizzle/0020_direct_messages_personal_tasks.sql`.

## Deploy
```powershell
npm run deploy:vinext
```

The included Wrangler config keeps the working D1 and VINEXT_KV_CACHE bindings.
R2 is intentionally not enabled because the current Cloudflare account reported error 10042. Profile/file uploads still require a storage solution.

## v13 features
- Project Pipeline drag-and-drop with persisted project stage/progress.
- Sahar promoted to ADMIN in seed and existing databases.
- Personal task CRUD for internal users.
- Public group chat + one-to-one direct messages.
- Private-message push notifications.
- FCM HTTP v1 delivery compatible with Cloudflare Workers.
