# Production readiness update

- Regenerated/verified `package-lock.json` against `https://registry.npmjs.org/`; `zod-validation-error@4.0.2` resolves from the public registry.
- Removed the exposed shared default password from the frontend and seed source.
- New staff credentials are generated securely and displayed once to administrators.
- Added `AMANA_SEED_PASSWORD` support for first production bootstrap.
- Added foreground browser notifications using the standard Notification API.
- Added blocked-permission UI and a Fix Permissions modal.
- Restricted Project Managers from staff writes, permission changes, and finance writes.
- Added five-attempt / fifteen-minute login protection by email or IP.
- Replaced the starter README with Amana Digital CRM setup and deployment documentation.

Validation note: dependency installation could not be completed in the audit container because its npm traffic was transparently redirected to an unavailable internal package proxy. The included lockfile itself contains public npm URLs and should be validated with `npm ci` in a normal local or CI environment.
