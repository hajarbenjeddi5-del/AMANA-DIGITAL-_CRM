# v36 — WhatsApp-style Team Chat actions and iOS keyboard fix

- Permanent three-dots UI removed.
- Desktop: a small chevron appears only when hovering/focusing a message.
- Touch/mobile: tapping the message bubble opens the actions bottom sheet directly.
- Reply, Copy, React, Forward and delete actions remain available.
- Removed the pointerdown preventDefault behavior that could suppress click on iOS.
- When the iOS keyboard opens, Team Chat temporarily fills the actual VisualViewport instead of subtracting multiple header heights.
- Composer fields remain at least 16px to prevent Safari focus zoom.
- Visible Team Chat build marker changed to v36.
