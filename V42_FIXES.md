# v42 — build correction

The v41 patch accidentally redeclared `rect` inside `openSmartMessageMenu`
even though `rect` was already a function parameter. It also referenced an
undefined `event` variable.

v42 removes those invalid lines and keeps the intended API:
`openSmartMessageMenu(messageId, rect)`.

All v41 smart menu positioning and iOS keyboard/layout CSS remains included.
