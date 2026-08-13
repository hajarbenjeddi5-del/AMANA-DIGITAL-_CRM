# v45 — Desktop Team Chat structure correction

The v44 regression came from targeting the wrong DOM hierarchy.

Actual DOM:
- `.chat-workspace-v43`
  - `aside.chat-directory`
  - `section.chat-card`

v45 therefore:
- rebases on v43 (before the broken v44 desktop patch)
- makes the workspace itself the two-column desktop grid
- keeps the directory as the left direct child
- keeps the chat card as the right direct child
- uses `minmax(0, 1fr)` and `min-width: 0` so resizing cannot push the message pane away
- keeps the chat card as header / scrollable messages / composer
- preserves all v43 mobile/iOS and floating-menu work
- build marker: v45
