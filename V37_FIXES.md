# v37 — Smart popup and iOS keyboard fix

- Message action popup is portaled to document.body.
- Uses getBoundingClientRect + window.visualViewport.
- Automatically flips above a message near the visible bottom.
- Clamps popup horizontally and vertically inside the visible viewport.
- Closes floating actions when the keyboard/VisualViewport changes.
- Removes the v36 fixed bottom-sheet behavior for the smart menu.
- Overrides the v36 fixed full-screen keyboard layout.
- Chat uses normal flex flow sized to VisualViewport/100dvh.
- Message list is the scrolling flex child; composer remains in flow.
- Mobile inputs stay at 16px.
- Visible build marker: v37.
