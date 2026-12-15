# Phase 7 — Reports: study guide

## Main features
Nine report pages and a Reports dashboard. Each page has filters, summary cards, tables, optional charts, **Print report**, and **Export CSV**.

## Files
| File | Job |
|---|---|
| `js/services/report-data.js` | Calculates each report from the saved records |
| `js/pages/reports.js` | Filters, drawing, charts, print and CSV |
| `css/reports.css` | Report layout and print rules |
| `assets/vendor/chart.umd.js` | Chart.js 4.4.9 (a local copy, so no internet is needed) |

## Data flow
1. The filters are written into the address, for example `#report-cash?month=2026-12`.
2. The page reads them and calls the report's `build(data, filters)` function.
3. `build` returns one plain object: `{ cards, charts, tables, notes }`.
4. The same object is drawn on screen, printed, and exported. So the CSV always matches the filtered page.

Money formulas are not repeated: reports call `finance-calculations.js`.

## HTML structure
A page header with buttons, a filter row, a grid of cards, then one panel for each chart and table. Each chart is a `<canvas>` element.

## CSS techniques
- `flex-wrap` lets the filters move to a new line on small screens.
- `@media print` hides the filters and forces light colors.
- `break-inside: avoid` keeps a card or chart on one printed page.

## JavaScript to study
- `filter`: keep records inside the period.
- `map`: turn records into table rows.
- `reduce`: add amounts into a total.
- `URLSearchParams`: read and write filter values.
- `null` compared with `0`: `null` means "we don't know", so the page shows **Not available**.
- `Blob` and a temporary link: how the CSV download works.

## Questions your professor may ask
**Why doesn't profit show zero when it is unknown?** Zero is a claim that there was no profit. "Not available" says the data is missing.

**Are the chart numbers hardcoded?** No. Charts receive the same calculated values as the tables.

**Why do some CSV cells start with `'`?** A spreadsheet could run text starting with `=`, `+`, `-` or `@` as a formula. The apostrophe keeps it as text.

**Why are some cards "as of today"?** Outstanding balances are what is owed now, not during the filtered period.
