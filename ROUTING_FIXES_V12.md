# Routing fixes v12

Fixed:
- Dashboard Upcoming Events > View all now navigates to `/#/calendar`, which is the CRM's actual client-side route.
- Added `app/calendar/page.tsx` so direct visits to `/calendar` safely redirect to `/#/calendar` instead of returning 404.
- Profile > Back to Overview now navigates explicitly to `/#/dashboard`.
- Reinforced Clear Chat button layout so icon/text remain aligned and do not overflow.

This archive preserves the full v11 project structure and existing files.
