# Al-Farouk ERP — Phase 8 (Complete Frontend System)

## Project Overview
Al-Farouk ERP is a specialized, frontend-only internal ERP workspace built for **Al-Farouk** (an electronics supply company). It connects tenders and practices, procurement and supplier pricing, warehouse inventory, delivery and shipping, accounting and invoicing, finance and payroll, and executive reporting inside a single unified application.

## Technology Stack
- **HTML5**: Semantic shell, `<dialog>` modals, accessible forms and tables.
- **CSS3**: Custom design-token system (`css/tokens.css`), light/dark theme support, responsive layout, and `@media print` stylesheets.
- **Vanilla JavaScript (ES6)**: Modular IIFE pattern sharing symbols through `window.ERP` so the app runs directly over `file://` without a build step or bundler.
- **Chart.js 4.4.9**: Local copy in `assets/vendor/chart.umd.js` (with license) for offline report visualizations.
- **No external frameworks**: No React, Angular, Vue, Bootstrap, or Tailwind.

## How to Run Locally
1. Extract the project archive.
2. Double-click `index.html` to open it in any modern browser (no server or `npm install` required), or serve the folder with VS Code Live Server.

### How the JavaScript Files Are Connected
The project avoids `import` / `export` ES modules because browsers block them on `file://`:
- `index.html` loads each `<script>` in dependency order (services before pages, `js/app.js` near the end).
- Each file wraps its code in `(() => { "use strict"; ... })();` to prevent global variable collisions.
- Files export via `Object.assign(window.ERP, { ... })` and import via `const { ... } = window.ERP;`.

## Demo Accounts
Select a role on the sign-in screen to auto-fill its demo credentials, or enter them manually:

| Role | Username | Password |
| --- | --- | --- |
| Company Owner | `owner@alfarouk.demo` | `OwnerDemo2026!` |
| Responsible Manager | `manager@alfarouk.demo` | `ManagerDemo2026!` |
| Sales Representative | `representative@alfarouk.demo` | `RepDemo2026!` |
| Accountant | `accountant@alfarouk.demo` | `AccountantDemo2026!` |

> **Note:** These public demo credentials are stored in frontend code (`js/data/demo-accounts.js`). They are not real accounts and must never be used for production systems.

## Demo Data Explanation
All pre-seeded tenders, components, suppliers (e.g., *Demo Factory North*), inventory SKUs, prices (illustrative EGP values), invoices, and activities in `js/data/demo-erp-seed.js` and `js/data/accounting-config.js` / `js/data/delivery-config.js` are fictional demonstration data—not actual Al-Farouk business records.

## Implemented Features (Phases 1–8)
- **Authentication, Shell & Role Permissions**: Sign-in validation, session persistence, role-based sidebar navigation, `Ctrl+K` page search, light/dark theme toggle, and live role-specific topbar notifications.
- **Dashboards (All 4 Roles)**:
  - *Company Owner* & *Accountant*: Live financial/accounting dashboards.
  - *Responsible Manager* & *Sales Representative*: Live operational KPIs, dynamically scaled workload queues, and recent activity feeds calculated from `localStorage` records.
- **Tenders & Practices**: Tender register, add/edit tender, tender details, required components, status progression (`New → Under Review → Pricing → Submitted → Awarded / Rejected`), linked submitted offers, and separate supply-order tracking (`Purchase Order Received → In Progress → Completed`).
- **Procurement**: Purchase requests linked to tenders/components/supply orders, supplier/factory directory, supplier price offers with lowest-price highlighting (manual manager selection), purchase recording, warehouse handover, purchase invoices, and activity history (`procurement-history` and `activity-history`).
- **Inventory & Warehouse**: Products/components register, stock overview (`available = on hand - reserved - quarantined - damaged`), Stock In (purchase receipts with separate defective tracking), Stock Out, movement history, customer returns (awaiting receipt → quarantine → inspection split), damaged products, factory returns, and two-step stock audits.
- **Delivery & Shipping**: Delivery orders (creating reserves stock; confirming receipt deducts stock once), representative assignment, printable delivery permits and internal supply orders, transit/delay/penalty tracking, returns collection, customs shipments, and delivery history.
- **Accounting & Finance**: Sales, purchase, return, and stock invoices; Cash In / Cash Out transactions; payment records; calculated balances; invoice cancellation with audit trail (`invoiceAudit`); financial reconciliation; monthly summary; company budget; revenue; operating expenses; Profit & Loss; outstanding payments; and payroll.
- **Reports & Analytics**: Reports dashboard plus 9 filterable reports (Monthly, Tender, Procurement, Inventory, Returns, Delivery, Financial, Cash In/Out, Profit & Loss) with Chart.js charts, **Export CSV** (formula-injection safe), and **Print report** layouts.

## Folder Structure
```text
al-farouk-erp/
├── assets/
│   ├── images/al-farouk-logo.jpg
│   └── vendor/                  (Chart.js 4.4.9 + license)
├── css/
│   ├── app.css, auth.css, components.css, dashboard.css
│   ├── delivery.css, finance.css, layout.css, reports.css
│   ├── tokens.css, workflows.css
├── docs/                        (Phase 4–7 study guides)
├── js/
│   ├── app.js, ui.js
│   ├── data/                    (configs, demo accounts, seed, permissions, registry)
│   ├── pages/                   (role & module UI renderers)
│   └── services/                (storage, auth, workflow, inventory, delivery, accounting, finance, reports)
├── index.html
└── README.md
```

## Security & Demo Limitations
This application is a **frontend-only demonstration**:
- **Frontend-only demo authentication**: Credentials live in client-side JS and can be inspected in browser DevTools.
- **No production-grade authorization**: Role checks in `js/data/permissions.js` and service functions guard UI workflows only and can be bypassed in the browser.
- **LocalStorage limitations**: Data is stored per browser under `localStorage` (`workflow-data`, etc.); there is no shared multi-user database, no cross-tab locking, and storage is subject to browser quota limits.
- **No real backend database**: Clearing browser site data resets the workspace to demo seed data.
- **No real email notifications**: Password recovery and notifications are UI-only; no emails are sent.
- **No real payment processing or tax engine**: Payment methods and EGP amounts are manual records without payment gateway integration, double-entry general ledger posting, or tax calculation.
- **Attachments**: File inputs store selected filenames only; binary files are not uploaded.

## Suggested Backend Integration Requirements
To move Al-Farouk ERP to production:
1. **Identity & Authorization**: Replace `js/services/auth.js` with server-side authentication (e.g., JWT/session cookies with hashed passwords) and enforce role-based access control (RBAC) on every API endpoint.
2. **Relational Database & Transactions**: Persist tenders, components, purchase requests, inventory items, stock movements, delivery orders, invoices, and transactions in an ACID database (e.g., PostgreSQL) so stock reservations, deductions, and invoice balances are atomic.
3. **Immutable Audit Log**: Store `activityHistory` and `invoiceAudit` server-side with append-only timestamps and authenticated user IDs.
4. **File Storage & Notifications**: Add object storage for tender attachments, supplier invoices, and proof-of-delivery scans, plus an email/notification service for password resets and workflow alerts.
5. **Company Rule Confirmation**: Confirm costing method, revenue/expense date basis, payment terms, customs clearance steps, and payroll deduction/tax rules with Al-Farouk before enabling automated financial posting.
