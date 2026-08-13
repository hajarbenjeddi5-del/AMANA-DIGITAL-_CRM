# v32
- Fixes the actual bug that kept the three-dot menu from opening: `messageMenuPosition` state had been inserted into ActivityList instead of TeamChat.
- Removes the accidental chat-only state from ActivityList.
- Applies keyboard-aware VisualViewport height to the actual `main`, `.content`, `.chat-workspace`, message list, and composer on mobile.
- Forces chat input controls to 16px minimum on mobile.
- Preserves v31/v30 unread, Reply/Copy/React/Forward, calendar/login, and other CRM fixes.
