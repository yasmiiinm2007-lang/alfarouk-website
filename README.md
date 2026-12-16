# Electronics Supply and Tender System

Frontend demonstration web application for the **Electronics Supply and Tender System**, aligned with the approved Use Case Diagram, Stakeholder Interviews, Resolved Decisions (`Section 9.4`), and `TRACEABILITY.md`.

## Internal Demo Accounts

The system provides four fixed internal login roles (the **Public Sector Company** is an external stakeholder with no login account):

| Role | Demo Email | Demo Password | Primary Scope |
|---|---|---|---|
| **Company Owner** | `owner@alfarouk.demo` | `OwnerDemo2026!` | `Monthly Report`, `Receive Monthly Profits`, `Grant Power of Attorney`, `Sign Documents and Checks` |
| **General Manager** | `manager@alfarouk.demo` | `ManagerDemo2026!` | Tenders & Bids, `Contact with the Public Sector Company`, `Submit on Behalf of the Company`, `Supply Orders`, Warehouse (`Goods In`, `Goods Out`, `Returns & Stocktaking`), `Authorize Delivery`, `Track Shipment`, `Check Company Budget`, `Distribute Salaries`, `Sign Documents and Checks` |
| **Sales Representative** | `representative@alfarouk.demo` | `RepDemo2026!` | `Requests from General Manager`, `Contact Manufacturer` / `Manufacturer price records`, `Deliver Supplies to Warehouse`, `Hand Over Goods`, `Collect Payment and Invoices`, `Returns collection` |
| **Accountant** | `accountant@alfarouk.demo` | `AccountantDemo2026!` | `Receive Invoice`, `Record Invoices in Excel`, `Invoice Audit Log` (edit/cancellation log), `Prepare Payroll`, read-only `Warehouse Summary` (`Goods In` & `Goods Out`), `Print Monthly Financial Reports` |

## Key Approved Scope
- **Tenders & Supply Orders**: Uses **Tender** consistently (no `Practice`), with plain-label Supply Order statuses (`Pending`, `Delivered`, `Closed`).
- **Warehouse**: Owned by the **General Manager**; movement records store `item name`, `quantity`, `date`, and `price` only (no item code). `Stocktaking` is a minimal step inside `Returns & Stocktaking`.
- **Reports & Exports**: Exactly two reports—**Monthly Report** (Company Owner) and **Print Monthly Financial Reports** (Accountant)—plus **Record Invoices in Excel** CSV export.
- **Browser Persistence**: Demo data is stored locally in the browser (`localStorage` / `sessionStorage`) under the `electronicsSupplyTenderSystem` prefix.
