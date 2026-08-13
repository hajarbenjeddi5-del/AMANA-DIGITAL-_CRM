# v29 chat fixes

This version corrects the previous v28 implementation.

- Adds a persistent `chat_read_states` table and `/api/messages/unread` API.
- Sidebar Team Chat badge is calculated from unread incoming group/private messages, not only notification records.
- Opening Team Chat marks incoming messages read and hides the badge.
- Message action menu uses a new isolated CSS class so Reply, Copy, React, Forward, Delete for me, and Delete for everyone remain visible.
- Repairs the malformed v28 CSS block that prevented the iOS 16px input rule from applying.
- Mobile chat/input controls use a minimum 16px font size and keyboard-safe dynamic viewport sizing.
- Existing v28/v27 and earlier CRM functionality is preserved.

One-time D1 migration: `drizzle/0024_chat_unread_state.sql`
