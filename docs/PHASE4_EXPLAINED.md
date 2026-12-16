# Phase 4 explained

## The one idea to remember
The screen never changes a quantity itself. It calls a function in `js/services/inventory-data.js`,
and that function checks the rules, changes the number, writes a stock movement, and saves.

    button click → form → confirm dialog → service function → LocalStorage → page is drawn again

If a rule fails, the function returns `{ ok: false, reason: "..." }` and nothing is saved.
The page turns `reason` into a message (`errorMessage()` in `js/pages/inventory.js`).

## The four quantities
| Field | Meaning |
|---|---|
| currentQuantity | everything physically in the warehouse |
| quarantinedQuantity | returned, waiting for inspection |
| damagedQuantity | defective, waiting to go back to the factory |
| availableQuantity | current − reserved − quarantined − damaged |

Example: 8 on hand, deliver 3 → 5. Organization returns 2 → on hand 7, quarantined 2, available 5.
Inspect: 1 usable, 1 defective → available 6, damaged 1. Return it to the factory → on hand 6.

## HTML
`index.html` has one empty `<main id="mainContent">` and two `<dialog>` elements (form and confirm).
JavaScript builds each inventory page inside `<main>`: a header, then `<section>` panels with tables.

## CSS (`css/workflows.css`)
- Grid: stat cards (`.workflow-card-grid`) and two-column forms (`.workflow-form`).
- Flexbox: page header buttons and table filters.
- `@media` queries: fewer columns on small screens. Wide tables scroll inside `.table-wrap`.
- Colors come from variables in `tokens.css`, so dark mode needs no extra inventory styles.

## Main functions (`inventory-data.js`)
| Function | Purpose |
|---|---|
| refreshItem | recalculates available quantity, stock status, condition |
| addMovement | writes one history line |
| receivePurchasedComponents | Stock In from a purchase, usable and defective |
| getDeliveryOptions | lists what can be delivered right now |
| recordDeliveryStockOut | creates a delivery order and removes stock |
| createCustomerReturn / receiveCustomerReturn / inspectCustomerReturn | the three return steps |
| returnDamagedToFactory | removes defective units |
| recordStockAudit / applyStockAuditAdjustment | count first, adjust second |

## How records connect
Records store each other's IDs instead of copies:

    tender → component → purchaseRequest → purchase → purchaseInvoice
                   ↓
             inventoryItem → stockMovement
                   ↓
             deliveryOrder → return → damagedProduct → factoryReturn

## JavaScript to study
1. `find`, `filter`, `some` - searching arrays.
2. `for...of` loops.
3. Template strings: `` `Deliver ${quantity}` ``.
4. Optional chaining `item?.name`: gives `undefined` instead of an error when `item` is missing.
5. Spread and `Set`: `Array.from(new Set([...ids, newId]))` adds an ID without duplicates.
6. Callbacks: `showConfirmDialog(message, function)` runs the function only after Confirm.
7. `window.ERP`: how files share functions (see "Run locally" in the README).

## Questions your professor might ask
- **Why keep movements if you already store the quantity?** The history explains how the number was reached.
- **Why is a returned product not available at once?** It must be inspected first.
- **Why can an old audit be refused?** Its count no longer matches the stock and would erase newer movements.
- **Is this secure?** No. It is frontend only; a backend must enforce roles and rules.

## Try changing it yourself
1. Change a message in `errorMessage()`.
2. Change the default low-stock level in `showProductForm()`.
3. Add a column to the stock overview table in `renderStockOverview()`.
