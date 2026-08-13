# v46 — Chat input/composer dock fix

- Right chat panel is now a strict flex column.
- Header: `flex: 0 0 auto`.
- Message list: `flex: 1 1 0%; min-height: 0; overflow-y: auto`.
- Composer/input bar: `flex: 0 0 auto` and remains permanently inside the visible chat panel.
- Input row and textarea use `min-width: 0` / `max-width: 100%`.
- Mobile chat keeps the composer above the iOS safe area and uses 16px inputs.
- Existing v45 desktop structure and v43 mobile/menu fixes are preserved.
- Build marker: v46.
