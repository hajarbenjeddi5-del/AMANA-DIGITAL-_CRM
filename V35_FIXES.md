# v35 final chat fix

- Uses one authoritative mounted message action menu.
- Three-dot trigger now stops pointerdown propagation before the message long-press handler.
- Outside-click close ignores every element marked with `data-chat-actions`.
- Reply / Copy / React / Forward / Delete actions remain mounted and clickable.
- iOS VisualViewport height and keyboard-open state drive the actual chat workspace height.
- Chat composer fields are hard-enforced at 16px.
- Viewport no longer disables user zoom.
- Visible `v35` badge is shown in Team Chat so deployment can be verified immediately.
