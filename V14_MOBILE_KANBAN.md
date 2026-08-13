# v14 Mobile Kanban Drag & Drop

- Keeps native HTML5 drag/drop for desktop mouse users.
- Adds a dedicated drag handle on coarse-pointer/touch devices.
- Uses Pointer Events and pointer capture for iOS/Android-compatible dragging.
- Highlights the pipeline stage under the finger.
- Auto-scrolls the Kanban board horizontally near the left/right edges.
- Persists the dropped project stage using the existing `setProjectStage()` backend PATCH flow.
- Normal card scrolling/tapping remains available because touch dragging is limited to the handle.
