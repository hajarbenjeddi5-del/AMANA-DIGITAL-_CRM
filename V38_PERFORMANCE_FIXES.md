# v38 — Mobile Team Chat performance fix

Changes applied:
- Visible build marker changed to v38.
- VisualViewport work is requestAnimationFrame-throttled.
- Removed the VisualViewport scroll listener; keyboard sizing reacts to resize/orientation only.
- Viewport height is written directly to a CSS variable instead of React state.
- Floating menus are cleared only when necessary during viewport changes.
- The filtered/mention-aware visible message list is memoized so unrelated TeamChat state changes do not repeatedly rebuild it.
- Added CSS containment for the message list and individual messages.
- Added content-visibility optimization where supported.
- Removed mobile backdrop filters, filters, and repeated message shadows.
- Restricted mobile transitions to opacity/transform.
- Preserved the v37 smart popup positioning and iOS keyboard fixes.
- Preserved 16px mobile chat inputs.

Note:
The existing chat already supports paginated `Load earlier messages`, so a new virtualization dependency was intentionally not added. This keeps reply/media/audio rendering stable while avoiding an unnecessary dependency and regression risk.
