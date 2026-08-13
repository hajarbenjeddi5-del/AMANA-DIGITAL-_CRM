# v24 fixes

- Calendar GET now explicitly merges persisted workspace meetings/events, task deadlines, and project deadlines.
- Newly created/updated calendar events stay in the local grid instead of being immediately overwritten by a stale background GET.
- Meryem and Sahar now receive the same Log Activity delete and Clear All capability as Admin/Amine, enforced in both frontend and backend.
- Existing project, task, chat, notification, authentication, and R2-ready changes from the supplied v22 project are preserved.
