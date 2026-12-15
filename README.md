# Al-Farouk ERP — Phase 7

This project is a frontend demonstration of Al-Farouk's internal ERP workspace. Phase 4 extends the existing Phase 1 design system and Phase 2 sign-in, role navigation, dashboards, and shell, along with the Phase 3 tender and procurement workflows, by adding connected inventory and warehouse management. It keeps the original company logo and its navy and blue branding.

## Run locally

Extract the zip first, then double-click `index.html`. No server or installation is needed. Live Server in Visual Studio Code also works.

### How the JavaScript files are connected
The files do not use `import` / `export`, because browsers block ES modules on `file://`. Instead:

- `index.html` loads each file with a normal `<script>` tag. A file must come **after** the files it uses.
- Each file wraps its code in `(() => { ... })();` so its private names do not clash with other files.
- A file shares functions with `Object.assign(window.ERP, { myFunction })` at the bottom, and takes what it needs with `const { myFunction } = window.ERP;` at the top.

When you add a new file, add its `<script>` tag to `index.html` in the right place.

## Demo accounts

Choose a role on the login page to fill its demo credentials, or use these values:

| Role | Username | Password |
| --- | --- | --- |
| Company Owner | `owner@alfarouk.demo` | `OwnerDemo2026!` |
| Responsible Manager | `manager@alfarouk.demo` | `ManagerDemo2026!` |
| Sales Representative | `representative@alfarouk.demo` | `RepDemo2026!` |
| Accountant | `accountant@alfarouk.demo` | `AccountantDemo2026!` |

These public demo credentials are stored in frontend code. They are not real accounts and must never be used for company systems.

## Phase 3 features

- Tender overview, tender register, add/edit tender, tender details, required-component management, tender offer register, and supplier price comparison.
- Tender status path: **New → Under Review → Pricing → Submitted → Awarded / Rejected**. Submission creates a linked offer record.
- Awarded tenders can receive a separate supply order. Supply-order progress is **Purchase Order Received → In Progress → Completed** and does not replace the tender status.
- Component records include specification, quantity, unit, estimated unit and total prices, availability, and notes. A component linked to a purchase request cannot be deleted.
- Procurement register pages for requests, suppliers/factories, supplier price records, purchase orders, purchase invoices, and activity history.
- A purchase request links its tender, component, supply order, and assigned sales representative. Representatives record offers; a manager manually selects one; the representative records the purchase and invoice; a warehouse handover can be recorded; accounting can mark invoice information received.
- Lowest available supplier unit price is highlighted for comparison. No offer is automatically selected.
- Tables include search, filters, sorting, pagination, status labels, and empty states. Forms and important workflow changes use dialogs and confirmation prompts.
- Sample data uses fictional electronics components and demo supplier names such as “Demo Factory North.” Names, tender organizations, prices, invoices, and activities are illustrative, not Al-Farouk business records.
- Tenders and procurement records are stored together under the browser-local `workflow-data` key. The records reference shared IDs instead of copying separate component, supplier, request, order, purchase, or invoice entities.

## Phase 4 inventory features

Pages: inventory dashboard, products/components, stock overview, Stock In, Stock Out, stock movements, returns management, damaged products, stock audit, and product details.

### Stock rules
- Quantities are whole numbers and never go below zero. Dates cannot be in the future.
- Available = on hand − reserved − quarantined − damaged. Nothing in Phase 4 reserves stock yet, so reserved stays 0.
- One product record can serve several tenders. A receipt with the same name, specification, and unit reuses the record.
- **Receiving a purchase:** only after the representative's handover, and only once. Units found defective are recorded as a separate "Defective from factory" Stock In and are never available.
- **Delivery:** handled by Phase 5 (below). A new order needs an awarded tender with a supply order, and cannot exceed available stock or what the tender still requires (delivered minus returned).
- **Customer return:** awaiting receipt → quarantine → inspection. One inspection can split the quantity into usable and defective.
- **Factory return:** removes defective units from on-hand stock and keeps the factory reference.
- **Audit:** saving a count changes nothing. A manager confirms a separate adjustment movement. If stock moved after the count, the audit is marked outdated and must be recounted.

### Links to other modules
- Tender details show delivered and in-stock quantities per component.
- The purchase invoice register shows received, defective, and returned-to-factory quantities for accounting.
- The manager dashboard "Stock items" card counts real product records. Other dashboard values are still samples.

### Proposed rules to confirm with the company
- Delivery requires a recorded supply order (the organization's order).
- Factory replacement receipts (not part of the confirmed movement list).
- Low-stock alert levels, audit adjustment approval by the manager only, and who may record a delivery.

## Phase 5 delivery features

Pages: delivery dashboard, delivery orders, representatives, assignments, shipment details, delivery permits, supply orders, delivery confirmation, returns collection, customs shipments, delivery history, and printable documents.

### Workflow
1. Manager confirms goods are ready: a delivery order is created (**Ready**) and stock is **reserved**.
2. Manager assigns a representative (**Assigned**) and prepares the delivery permit and supply order.
3. Representative receives the goods, then starts transit (**In Transit**).
4. Representative or manager confirms receipt with recipient name and proof reference. **Stock is deducted here only, once.**
5. The result is **Delivered**, **Partially Delivered**, or **Returned**. Rejected units create a return: collect → quarantine → inspect. Units not handed over are released back to available stock.

**Delayed** remembers the previous step and can be resumed. **Cancelled** releases the reserved stock. Every change is kept in the order's status history.

One delivery order carries one product. Prepare another order for another product or for the remaining quantity.

### Delays, shipments, accounting
- Delay records hold reason, notification date, excuse date, penalty status, and an amount typed by the manager. No penalty formula exists.
- Customs shipments hold a reference, shipment and clearance status, responsible manager, and follow-up notes. Status lists are in `js/data/delivery-config.js`.
- Shipment details show the accepted quantity after returns, which Phase 6 will invoice.

### Questions to confirm with the company
- Are there official templates for the permit, supply order, confirmation, and return record?
- Is "Supply Order" in delivery an internal document (assumed here) or only the organization's order?
- Is an excuse on time only when submitted before the delivery date (assumed), or also on that day?
- Who may enter penalties and confirm receipts?
- What are the real customs clearance steps?

## Phase 6 accounting and finance features

Accounting pages: dashboard, sales, purchase, return and stock invoices, Cash In, Cash Out, financial transactions, payment records, invoice history, cancelled invoices, reconciliation. Finance pages: monthly summary, company budget, revenue, expenses, Profit & Loss, outstanding payments, payroll.

Only the accountant can change financial records. The owner reads finance pages and history; the manager reads the budget.

### Invoice rules
- Purchase invoices from procurement appear automatically. The accountant can add company-stock or replacement invoices (these do not change warehouse stock).
- Sales invoices can bill only units the organization kept, once. The unit price is typed by the accountant.
- Return invoices copy the original unit price. A return made before invoicing needs none, because it is never billed.
- Invoices and transactions are cancelled, never deleted. An invoice with payments or return invoices cannot be cancelled until those are cancelled.
- The amount cannot be edited while payments or return invoices are linked.
- No tax is added or calculated.

### Calculation assumptions (`js/services/finance-calculations.js`)
| Figure | Definition |
|---|---|
| Revenue | Sales invoices dated in the month − customer return invoices dated in the month |
| Cash received / paid | Active transactions dated in the month |
| Operating expenses | Paid company expenses + paid salaries. Factory payments are not expenses |
| Balance due | Amount − return invoices − payments + refunds |
| Outstanding | Sum of positive balances, all months |
| Cost of sales (optional) | Kept units × average purchase price of that component after factory returns |
| Gross / net profit | Revenue − cost of sales / gross profit − operating expenses |
| Budget "paid" | Cash Out in the month for that line |

Profit is off until the accountant configures the cost definition, and shows "Not available" when a cost is missing. Demo opening stock has no purchase invoice, so selling it can leave profit unavailable. Revenue is counted by invoice date while expenses are counted by payment date; the company should confirm this.

Limits: a cheque counts as paid on its record date; an advance can be recorded only against an existing invoice; records created before Phase 6 have no creation entry in the history.

### Questions to confirm with the company
- Should revenue and expenses follow invoice dates or payment dates?
- Which cost method applies to sold goods?
- What are the payment terms and due dates?
- How are advances and uncleared cheques treated?
- How is payroll calculated (deductions, tax, insurance)?

## Phase 7 reports

Pages: Reports dashboard, and monthly, tender, procurement, inventory, returns, delivery, financial, Cash In / Cash Out, and Profit & Loss reports.

| Role | Reports |
|---|---|
| Company Owner | All |
| Responsible Manager | Tenders, procurement, inventory, returns, delivery |
| Accountant | Financial, Cash In / Cash Out, Profit & Loss |
| Sales Representative | None |

- Filters: date range, month, year, tender, product, transaction or movement type, invoice category, and delivery status, where each applies. Month overrides year, and year overrides the date range.
- **Export CSV** contains the filtered data on screen and opens in Excel. **Print report** uses a light, print-friendly layout.
- Charts use Chart.js 4.4.9, stored locally in `assets/vendor/` with its license.

### Definitions (proposed, to confirm with the company)
- An **operation** is one supply order. It is completed when every required component is delivered, after returns.
- Duration runs from the order's received date to its last delivery, or to today while open.
- Tender reports use the tender's creation date; delivery reports use the expected delivery date.
- Money figures follow the Phase 6 definitions below. Budget compares whole months. Outstanding amounts are as of today.

A figure shows **Not available** when records cannot support it, for example profit before the cost definition is configured, or expenses filtered by tender (expenses are not linked to tenders).

## Roles and permissions

The configurable role-to-page rules live in `js/data/permissions.js`. Managers can manage tenders and procurement. Representatives see their assigned purchase requests and can record offers, purchases, and handovers. Accountants can review purchase invoices and mark their information received. Owners have the overview and finance navigation configured from the prior phase.

The app checks permissions before rendering a hash route, as well as when building navigation. These checks and all demo credentials are client-side only. Visitors can inspect or change browser code and storage. Production use needs backend identity checks and authorization for every protected request.

## Demo limitations

- Browser LocalStorage is the demo data store; it is not a shared database and is not suitable for confidential data.
- Attachments store selected file names only. File contents are not uploaded.
- Password recovery does not send email.
- This is not double-entry bookkeeping. Prices are illustrative EGP values; tax and approval rules are not implemented.
- Inventory, delivery orders, supplier references, and audit records are browser-local demo data, not shared operational records.
- LocalStorage saves one data object at a time; two open tabs are not coordinated.
- Proof of delivery stores a reference and file name only; no signatures or file uploads.
- The activity list is editable browser demo data, not a secure or immutable audit log.
- Frontend checks support workflow review only and do not provide real security.

## Project structure

```text
al-farouk-erp/
├── assets/
│   ├── images/al-farouk-logo.jpg
│   └── vendor/  (Chart.js and its license)
├── css/
│   ├── app.css
│   ├── auth.css
│   ├── components.css
│   ├── dashboard.css
│   ├── delivery.css
│   ├── finance.css
│   ├── layout.css
│   ├── reports.css
│   ├── tokens.css
│   └── workflows.css
├── js/
│   ├── app.js
│   ├── ui.js
│   ├── data/
│   │   ├── dashboard-data.js
│   │   ├── accounting-config.js
│   │   ├── delivery-config.js
│   │   ├── demo-accounts.js
│   │   ├── demo-erp-seed.js
│   │   ├── module-registry.js
│   │   └── permissions.js
│   ├── pages/
│   │   ├── accounting.js
│   │   ├── finance.js
│   │   ├── finance-ui.js
│   │   ├── delivery.js
│   │   ├── delivery-documents.js
│   │   ├── inventory.js
│   │   ├── procurement.js
│   │   ├── reports.js
│   │   ├── shared.js
│   │   └── tenders.js
│   └── services/
│       ├── accounting-data.js
│       ├── finance-calculations.js
│       ├── auth.js
│       ├── delivery-data.js
│       ├── erp-data.js
│       ├── inventory-data.js
│       ├── report-data.js
│       └── storage.js
├── docs/ (study guides)
├── index.html
└── README.md
```

## Next phase

Phase 8: **Full System Integration & Final Testing.**

1. Replace the sample values and queue bars on the manager and representative dashboards. Apart from the manager's "Stock items" and "Pending deliveries", they are still Phase 2 samples and can disagree with the reports.
2. Review any remaining placeholder pages.
3. Test one operation from tender to payment to report, with all four roles.
4. Check permissions, mobile layout, dark mode, and printing across all pages.

Study guides are in `docs/`.
