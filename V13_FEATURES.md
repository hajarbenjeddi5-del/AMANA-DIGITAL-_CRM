# Amana Digital CRM v13

Implemented:
- Native HTML5 drag-and-drop for Project Pipeline cards, with optimistic UI and persisted PATCH updates.
- Sahar promoted to ADMIN in seed data and existing databases.
- Personal task creation/management for all internal users; employee-created tasks are always self-assigned.
- Dual Team Chat: public "Amana Digital Team" group plus private one-to-one direct messages.
- Private-message push notifications.
- FCM HTTP v1 push implementation for Cloudflare Workers (removes firebase-admin SDK_VERSION runtime crash).

Database changes:
- messages.recipient_id (nullable user FK)
- messages.message_kind ("group" | "private", default "group")

`ensureSeeded()` applies additive ALTER TABLE statements automatically to legacy local/D1 databases.
