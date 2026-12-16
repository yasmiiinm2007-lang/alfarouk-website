// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};

const roles = {
  owner: { label: "Company Owner", initials: "CO" },
  manager: { label: "General Manager", initials: "M" },
  representative: { label: "Sales Representative", initials: "R" },
  accountant: { label: "Accountant", initials: "AC" }
};

const pageCatalog = {
  dashboard: { title: "Dashboard", group: "Overview", icon: "⌂", description: "Role-specific operational summary" },

  // Company Owner
  "report-monthly": { title: "Monthly Report", group: "Company Owner", icon: "▥", description: "Review Monthly Reports" },
  "monthly-profits": { title: "Receive Monthly Profits", group: "Company Owner", icon: "↗", description: "View monthly profit and record receipt" },
  "power-of-attorney": { title: "Grant Power of Attorney", group: "Company Owner", icon: "▧", description: "Grant Power of Attorney to the General Manager" },
  "sign-documents": { title: "Sign Documents and Checks", group: "Administration", icon: "✓", description: "Sign documents and checks" },

  // Tenders & Bids (General Manager)
  "tenders-overview": { title: "Tenders overview", group: "Tenders & Bids", icon: "▤", description: "Tender progress and overview" },
  "all-tenders": { title: "All tenders", group: "Tenders & Bids", icon: "▤", description: "Search and manage tender records" },
  "add-tender": { title: "Add new tender", group: "Tenders & Bids", icon: "+", description: "Create a tender record" },
  "tender-details": { title: "Tender details", group: "Tenders & Bids", icon: "▣", description: "Tender record and required components" },
  tenders: { title: "Tenders", group: "Tenders & Bids", icon: "▤", description: "Tender workspace", navigationHidden: true },
  "price-comparison": { title: "Evaluate Bids & Prices", group: "Tenders & Bids", icon: "⇄", description: "Compare recorded manufacturer prices" },
  "submitted-bids": { title: "Submitted Bids", group: "Tenders & Bids", icon: "▧", description: "Submitted tender bids" },
  "contact-psc": { title: "Contact with the Public Sector Company", group: "Tenders & Bids", icon: "✉", description: "Record written or electronic contact with the Public Sector Company" },
  "submit-on-behalf": { title: "Submit on Behalf of the Company", group: "Tenders & Bids", icon: "➤", description: "Submit on behalf of the company" },

  // Warehouse (General Manager)
  inventory: { title: "Warehouse overview", group: "Warehouse", icon: "▦", description: "Warehouse balances and activity" },
  "products-components": { title: "Products / components", group: "Warehouse", icon: "▦", description: "Warehouse product and tender component records" },
  "stock-overview": { title: "Stock overview", group: "Warehouse", icon: "▤", description: "Current, available, quarantined, and damaged quantities" },
  "stock-in": { title: "Goods In", group: "Warehouse", icon: "↓", description: "Supplies, returns, and replacements received into the warehouse" },
  "stock-out": { title: "Goods Out", group: "Warehouse", icon: "↑", description: "Deliveries to Public Sector Company and defective returns to Manufacturer" },
  "stock-movements": { title: "Warehouse Entry and Exit", group: "Warehouse", icon: "↕", description: "Record warehouse entry and exit (item name, quantity, date, price)" },
  "returns-management": { title: "Returns & Stocktaking", group: "Warehouse", icon: "↩", description: "Receive, inspect, approve returns, and perform minimal stocktaking" },
  "damaged-products": { title: "Damaged products", group: "Warehouse", icon: "⚠", description: "Defective and quarantined product records" },
  "inventory-item-details": { title: "Product details", group: "Warehouse", icon: "▣", description: "Product record and movement history", navigationHidden: true },

  // Delivery & Shipments (General Manager / Sales Representative)
  delivery: { title: "Delivery dashboard", group: "Delivery & Shipments", icon: "➤", description: "Delivery status overview" },
  "delivery-orders": { title: "Delivery orders", group: "Delivery & Shipments", icon: "▣", description: "Prepare and follow delivery orders" },
  representatives: { title: "Sales Representatives", group: "Delivery & Shipments", icon: "◎", description: "Sales Representative records" },
  assignments: { title: "Assignments", group: "Delivery & Shipments", icon: "⇄", description: "Who delivers what" },
  "shipment-details": { title: "Shipment details", group: "Delivery & Shipments", icon: "▣", description: "One delivery order", navigationHidden: true },
  "delivery-permits": { title: "Delivery permits", group: "Delivery & Shipments", icon: "▧", description: "Authorize delivery permits" },
  "delivery-supply-orders": { title: "Supply order documents", group: "Delivery & Shipments", icon: "▧", description: "Authorize delivery supply orders" },
  "delivery-confirmation": { title: "Hand Over Goods", group: "Delivery & Shipments", icon: "✓", description: "Hand over goods to Public Sector Company" },
  "returns-collection": { title: "Returns collection", group: "Delivery & Shipments", icon: "↩", description: "Collect returned components" },
  "track-shipment": { title: "Track Shipment", group: "Delivery & Shipments", icon: "✈", description: "Track external and delivery shipments" },
  "delivery-history": { title: "Delivery history", group: "Delivery & Shipments", icon: "◴", description: "Finished deliveries" },
  "delivery-document": { title: "Document", group: "Delivery & Shipments", icon: "▧", description: "Printable document", navigationHidden: true },

  // Sales Representative & Purchasing
  "assigned-orders": { title: "Assigned orders", group: "My Work", icon: "▣", description: "Orders assigned to the Sales Representative" },
  "purchase-requests": { title: "Requests from General Manager", group: "My Work", icon: "⇄", description: "Requests for components from the General Manager" },
  "purchase-request-details": { title: "Request details", group: "Purchasing", icon: "▣", description: "Linked request, manufacturer prices, purchase, and invoice", navigationHidden: true },
  "required-components": { title: "Required components", group: "Purchasing", icon: "▦", description: "Components needed for tender work" },
  "collect-payment-invoices": { title: "Collect Payment and Invoices", group: "My Work", icon: "✓", description: "Record payment and accepted/returned invoices from Public Sector Company" },
  suppliers: { title: "Manufacturers", group: "Purchasing", icon: "▧", description: "Demo manufacturer directory" },
  "supplier-prices": { title: "Manufacturer price records", group: "Purchasing", icon: "⇄", description: "Manufacturer price quotes" },
  "supply-orders": { title: "Supply Orders", group: "Purchasing", icon: "▣", description: "Supply orders (Pending, Delivered, Closed)" },

  // Accounting & Finance
  accounting: { title: "Accounting dashboard", group: "Accounting", icon: "▧", description: "Accounting overview" },
  "sales-invoices": { title: "Sales invoices", group: "Accounting", icon: "▧", description: "Invoices from Public Sector Company" },
  "purchase-invoices": { title: "Purchase invoices", group: "Accounting", icon: "▧", description: "Manufacturer purchase invoices" },
  "return-invoices": { title: "Return invoices", group: "Accounting", icon: "↩", description: "Returned component invoices" },
  "stock-invoices": { title: "Stock invoices", group: "Accounting", icon: "▦", description: "Company stock invoices" },
  "cash-in": { title: "Cash In", group: "Accounting", icon: "↓", description: "Money received" },
  "cash-out": { title: "Cash Out", group: "Accounting", icon: "↑", description: "Money paid" },
  "financial-transactions": { title: "Financial transactions", group: "Accounting", icon: "↕", description: "All transactions" },
  "payment-records": { title: "Payment records", group: "Accounting", icon: "✓", description: "Invoice payments" },
  "invoice-history": { title: "Invoice Audit Log", group: "Accounting", icon: "◴", description: "Accountant invoice edit and cancellation audit log" },
  "cancelled-invoices": { title: "Cancelled invoices", group: "Accounting", icon: "×", description: "Cancelled invoices" },
  reconciliation: { title: "Financial reconciliation", group: "Accounting", icon: "⇄", description: "Compare records" },
  "invoice-details": { title: "Invoice", group: "Accounting", icon: "▧", description: "One invoice", navigationHidden: true },
  "warehouse-summary": { title: "Warehouse Summary", group: "Accounting", icon: "▦", description: "Read-only Goods In and Goods Out summary" },
  "budget-overview": { title: "Check Company Budget", group: "Finance", icon: "◷", description: "Check company budget before submitting a bid" },
  "outstanding-payments": { title: "Outstanding payments", group: "Finance", icon: "◷", description: "Amounts still due" },
  payroll: { title: "Payroll", group: "Finance", icon: "◎", description: "Prepare payroll and distribute salaries" },
  "report-financial": { title: "Print Monthly Financial Reports", group: "Reports", icon: "▥", description: "Print Monthly Financial Reports" }
};

const rolePageAccess = {
  owner: [
    "dashboard",
    "report-monthly",
    "monthly-profits",
    "power-of-attorney",
    "sign-documents"
  ],
  manager: [
    "dashboard",
    "tenders", "tenders-overview", "all-tenders", "add-tender", "tender-details",
    "required-components", "price-comparison", "submitted-bids", "contact-psc", "submit-on-behalf",
    "purchase-requests", "purchase-request-details", "suppliers", "supplier-prices", "supply-orders",
    "inventory", "products-components", "stock-overview", "stock-in", "stock-out", "stock-movements",
    "returns-management", "damaged-products", "inventory-item-details",
    "delivery", "delivery-orders", "representatives", "assignments", "shipment-details",
    "delivery-permits", "delivery-supply-orders", "track-shipment", "delivery-history", "delivery-document",
    "budget-overview", "payroll", "sign-documents"
  ],
  representative: [
    "dashboard",
    "purchase-requests", "purchase-request-details", "required-components",
    "price-comparison", "supplier-prices", "supply-orders", "purchase-invoices",
    "assigned-orders", "delivery-orders", "shipment-details", "delivery-confirmation",
    "collect-payment-invoices", "returns-collection", "returns-management", "delivery-document"
  ],
  accountant: [
    "dashboard",
    "accounting", "sales-invoices", "purchase-invoices", "return-invoices", "stock-invoices",
    "cash-in", "cash-out", "financial-transactions", "payment-records",
    "invoice-history", "cancelled-invoices", "reconciliation", "invoice-details",
    "outstanding-payments", "payroll", "warehouse-summary", "report-financial"
  ]
};

function getRoleNavigation(roleId) {
  const allowedPages = rolePageAccess[roleId] || [];
  const pages = allowedPages.filter((pageId) => !pageCatalog[pageId]?.navigationHidden).map((pageId) => ({ id: pageId, ...pageCatalog[pageId] }));
  const groups = [...new Set(pages.map((page) => page.group))];
  return pages.sort((first, second) => groups.indexOf(first.group) - groups.indexOf(second.group));
}

function canAccessPage(roleId, pageId) {
  return Boolean(rolePageAccess[roleId]?.includes(pageId) && pageCatalog[pageId]);
}

Object.assign(window.ESTS, { roles, pageCatalog, rolePageAccess, getRoleNavigation, canAccessPage });
})();
