# Amana Digital CRM - Complete Session Updates v10

This archive is based on the full user-provided project and preserves the original project structure, including:
- `.env.local`
- `.wrangler`
- `.sites-runtime`
- all source/configuration files that existed in the supplied ZIP

Applied updates:
1. Safer avatar upload backend with guaranteed JSON errors and safe frontend response parsing.
2. Upcoming Events `View all` now links to `/calendar`.
3. ADMIN-only `Clear Chat` backend endpoint and UI action.
4. `Delete for Me` hides individual messages only for the current user using per-user localStorage.
5. Mentions tab filters messages to explicit `@username` / account tag mentions.
6. Storage progress indicator changes dynamically: green below 70%, yellow/orange from 70% to 90%, red above 90%.

Important:
- Production avatar persistence still requires a Cloudflare R2 `FILES` binding. Without R2, the API now returns a clear JSON error instead of crashing.
- `.env.local` is included because the user explicitly requested the complete original project package. Treat it as sensitive and do not publish it publicly.
