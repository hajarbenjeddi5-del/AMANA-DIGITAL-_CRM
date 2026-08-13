# v43 — Real mobile chat fix

What changed:
- Unique `.chat-workspace-v43` selector isolates the mobile layout from all old chat CSS patches.
- Chat height is calculated from the actual visible VisualViewport minus the chat shell's current top position.
- No VisualViewport scroll listener; resize/orientation only, throttled with requestAnimationFrame.
- Only the message list shrinks/scrolls. Composer stays in normal flex flow.
- Unique `.chat-floating-menu-v43` class prevents old `!important` left/top rules from forcing the popup into the top-left corner.
- Floating menu position is supplied through CSS custom properties used with `!important`.
- Message polling reduced from 4s to 8s and paused when the page is hidden.
- Unread polling reduced from 6s to 15s outside the chat and paused when hidden.
- Mobile effects/shadows/transitions remain lightweight.
- Build marker changed to v43.
