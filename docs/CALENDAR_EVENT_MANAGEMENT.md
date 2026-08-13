# Calendar event editing and deletion

The Calendar Agenda view now includes an **Actions** column for real calendar events (`Meeting`, `Call`, `Follow-up`, `Team Event`). Administrators can edit or delete any calendar event. An event organizer may also edit/delete their own event when their role has calendar write access.

Project and task deadline rows remain read-only in Calendar because their source records must be changed from Projects or Tasks.

## API

- `PATCH /api/calendar?id=<meetingId>` updates the persisted D1 `meetings` row and attendee rows.
- `DELETE /api/calendar?id=<meetingId>` deletes attendee links and the persisted D1 `meetings` row.
- Both operations validate workspace ownership. The service additionally requires the current user to be the organizer unless the user is an `ADMIN`.

Notification delivery is best-effort after the database write. A WhatsApp/Firebase/email/SMS delivery failure cannot undo a successful edit or delete.
