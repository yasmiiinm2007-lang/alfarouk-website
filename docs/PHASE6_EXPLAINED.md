# Phase 6 explained

## The one idea to remember
**Balances are never saved. They are calculated from invoices and payments every time.**
So there is nothing to get out of step, and nothing is counted twice.

## Files
| File | Job |
|---|---|
| js/services/finance-calculations.js | formulas only; reads data, saves nothing |
| js/services/accounting-data.js | rules for saving, and the audit history |
| js/pages/accounting.js | invoices, cash, history, reconciliation |
| js/pages/finance.js | summary, budget, profit, payroll |
| js/pages/finance-ui.js | shared buttons, cards, messages |
| js/data/accounting-config.js | categories and labels you can edit |

## Worked example
1. Deliver 4, the organization keeps 3. Sales invoice: 3 × 10,000 = 30,000.
2. Payment 10,000 → balance 20,000 (**Partially paid**). Then pay 20,000 → **Paid**.
3. One unit is returned later. Return invoice 10,000 → balance −10,000 (**Credit due**).
4. Refund 10,000 → balance 0. Revenue for the month is 20,000.

Buying 100,000 of stock is **not** an expense. It becomes a cost only when units are sold,
and only if the cost definition is turned on.

## Data flow
    confirmed delivery → sales invoice → Cash In
    purchase → purchase invoice → Cash Out
    return → return invoice → refund

Each record stores IDs (`deliveryOrderId`, `originalInvoiceId`, `invoiceId`, `returnRecordId`).

## Audit history
`addAudit()` writes reference, action, old value, new value, user, time, and reason.
`updateInvoice()` calls it once for each changed field.

## HTML and CSS
Pages reuse the earlier panels, tables, dialogs, and stat cards. `<input type="month">` picks the month.
`finance.css` adds only a few small rules.

## JavaScript to study
- `reduce` to add up amounts (see `sum()`).
- `filter` then `sum`: choose records first, add second.
- `Math.round(value * 100) / 100` keeps money to two decimals.
- `null` meaning "unknown" in `averageUnitCost`, which is different from zero.

## Questions your professor might ask
- **Why not store the balance?** A stored balance can disagree with the payments.
- **Why is a factory payment not an expense?** The money became stock that the company still owns.
- **Why cancel and not delete?** The history must show what happened.
- **Is this real accounting software?** No. No double-entry ledger, tax, or secure audit log.

## Try changing it yourself
1. Add an expense type in `accounting-config.js`.
2. Add a card to `renderSummary()`.
3. Change a message in `errorMessages`.
