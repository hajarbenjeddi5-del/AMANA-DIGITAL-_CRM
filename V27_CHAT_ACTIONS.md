# v27 Team Chat actions

Implemented:
- Reply to a specific message, with quoted preview above the composer and inside the sent message.
- Copy message text to clipboard with a lightweight confirmation toast.
- Emoji reactions with persistent per-user reactions and counters.
- Forward a message to the group channel or another internal team member.
- Forwarded attachments remain safe when the original message is later deleted.
- Existing direct/group chat behavior, Clear for me, deletion, mobile layout, notifications, and prior CRM fixes are preserved.

Database migration required:
drizzle/0023_message_actions.sql
