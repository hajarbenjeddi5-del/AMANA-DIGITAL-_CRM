# v41 — Smart action menu + iOS keyboard stack

- Rebased on the working v40 TeamChat implementation.
- Build marker changed to v41.
- Message action menu positioning is clamped to the current VisualViewport.
- Menu flips above its trigger when there is not enough visible space below.
- Menu is fixed/high-z-index so chat overflow containers cannot clip it.
- Open floating menus close when iOS changes the visual viewport.
- VisualViewport uses resize/orientation only and requestAnimationFrame throttling.
- Chat shell owns the visible viewport height.
- Header and composer are non-shrinking flex children.
- Message list is the only flex child that shrinks/scrolls above the keyboard.
- Mobile inputs remain 16px to prevent iOS Safari focus zoom.
