# v33

This version removes the fragile portal/position dependency for the message action menu.

- The three-dot menu now renders directly inside the actual message component.
- Reply, Copy, React, Forward, Delete for me, and Delete for everyone are all in the mounted DOM.
- Clicking the three dots only toggles that message's menu.
- Mobile action menu becomes a fixed bottom sheet so it cannot be clipped.
- Chat composer textarea has an inline 16px font-size plus CSS enforcement to stop iOS Safari focus zoom.
- Existing unread, calendar, login, and prior CRM fixes are preserved.
