# v28 unread chat badge + iOS input stability

- Sidebar Team Chat badge is derived from unread chat/message notifications.
- Badge hides at zero and disappears immediately when Team Chat opens.
- Opening Team Chat marks only message notifications as read; calendar/task/project notifications remain untouched.
- Mobile chat and other form controls use a minimum 16px font-size to prevent iOS Safari focus zoom.
- Viewport and dynamic viewport rules keep the chat composer stable when the virtual keyboard opens.
