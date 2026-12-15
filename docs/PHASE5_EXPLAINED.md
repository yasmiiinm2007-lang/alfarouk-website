# Phase 5 explained

## The one idea to remember
**Creating an order reserves stock. Confirming receipt deducts it.**

| Step (8 units in stock, order 5) | On hand | Reserved | Available |
|---|---|---|---|
| Before | 8 | 0 | 8 |
| Order created | 8 | 5 | 3 |
| In transit | 8 | 5 | 3 |
| Confirmed: 3 accepted, 1 returned | 4 | 0 | 4 |
| Return received by warehouse | 5 | 0 | 4 (1 in quarantine) |

The 1 unit that was never handed over simply becomes available again.

## Files
| File | Job |
|---|---|
| js/services/delivery-data.js | rules: create, assign, move, confirm, delay, penalty |
| js/pages/delivery.js | tables, forms, buttons |
| js/pages/delivery-documents.js | printable sheets |
| js/data/delivery-config.js | status names you can edit |
| css/delivery.css | timeline, document sheet, print rules |

## How status changes are controlled
Each function first checks the current status, for example `startTransit` only accepts `assigned`.
`deliveryActions()` in `delivery.js` shows only the buttons that fit the status and the user.
The service checks again, so the rule does not depend on the buttons.

**Why can't stock be deducted twice?** `confirmDelivery` needs an order in transit with no
`stockMovementId`. After confirming, the status changes and the movement ID is saved.

**Delayed** stores `statusBeforeDelay`, so `resumeDelivery` knows where to go back.

## HTML and CSS
- Shipment facts use a description list (`dl`, `dt`, `dd`); the history uses an ordered list (`ol`).
- `dl` is a two-column grid.
- `@media print` hides the sidebar and buttons, so `window.print()` prints only the sheet.

## JavaScript to study
- Object lookup for labels: `deliveryStatusLabels[status]`.
- `Object.entries()` to turn an object into select options.
- `Object.assign()` to update several fields at once.
- `??` uses the right side only when the left is missing.
- Arrays of pairs: `["Assign", function]` becomes a button.

## Try changing it yourself
1. Add a customs status in `delivery-config.js` and see it appear in the form.
2. Add a row to the printed document in `documentRows()`.
3. Add a dashboard card in `renderDashboard()`.
