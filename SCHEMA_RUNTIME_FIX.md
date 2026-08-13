# Runtime schema and task creation fix

This build fixes two independent failures observed in local D1 development:

1. `GET /api/storage` failed because `file_versions` and related media tables were missing.
2. `POST /api/crm?resource=tasks` could save the task and then return HTTP 500 when an optional notification/WhatsApp side effect failed.

## Changes

- `db/seed.ts` now creates all feature tables used by the current Drizzle schema, including file versioning, milestones, dependencies, leads, proposals, payments, and WhatsApp outbox/settings.
- Required indexes are created with `IF NOT EXISTS`.
- `lib/storage-quota.ts` treats an unavailable optional table as empty instead of crashing the dashboard.
- `app/api/crm/route.ts` separates primary record creation from audit, in-app notification, and WhatsApp side effects. A saved task is no longer reported as failed because an optional integration is unavailable.
- Task notification records now explicitly include title, priority, and event ID.

TypeScript validation: `tsc --noEmit` passes.
