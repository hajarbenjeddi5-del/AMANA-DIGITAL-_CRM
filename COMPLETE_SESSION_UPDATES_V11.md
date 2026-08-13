# Complete Update v11

- Added `wrangler.jsonc` with the existing D1 DB, `FILES` R2 binding, and SPA fallback.
- Updated `vite.config.ts` to use that config instead of site-creator placeholder bindings.
- Fixed Clear Chat sizing/alignment so its label stays inside the button.
- Preserved prior v10 fixes and full local project structure.
- Kept Windows build script as `vinext build`.

The Cloudflare account must contain an R2 bucket named `amana-digital-crm-files` before deployment.
