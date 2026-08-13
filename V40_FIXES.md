# v40 — Chat crash + mobile layout fix

- Rebased on v38, where the complete TeamChat logic is intact.
- Fixes the v39 regression that accidentally removed TeamChat helper functions/state setup before render.
- Preserves chat APIs, unread badge, smart message actions, reply/copy/react/forward, and performance optimizations.
- Uses a narrow, safe VisualViewport resize handler that only writes --chat-vvh.
- Mobile chat is a normal flex column: header fixed-size, messages scroll/shrink, composer fixed-size in normal flow.
- Mobile chat inputs remain 16px to prevent iOS focus zoom.
- Build marker changed to v40.
