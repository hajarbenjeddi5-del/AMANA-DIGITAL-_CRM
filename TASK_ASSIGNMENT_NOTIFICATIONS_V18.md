# v18 — Secure task assignment + task/project push notifications

## Assignment permissions
- ADMIN and PROJECT_MANAGER can assign a task to any active internal team member.
- CONTENT_MANAGER, DESIGNER, EMPLOYEE and INTERN can create/manage only self-assigned tasks.
- The UI locks regular users to their own account, but the API independently enforces the rule and ignores forged `assignedTo` values.
- The API validates that privileged assignments target an active non-client user.

## Notifications
- Task assignment/reassignment, progress/status changes and completion create in-app notifications and use the existing FCM HTTP v1 delivery path when the recipient has mobile push enabled.
- Project assignment and pipeline stage changes do the same.
- Notification delivery is best-effort after the D1 write, so an FCM failure does not roll back the task/project update.
- Existing CRM refresh polling remains the realtime UI fallback; FCM handles mobile/background delivery.
