// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};

const roles = {
  owner: { label: "Company Owner", initials: "CO" },
  manager: { label: "Responsible Manager", initials: "RM" },
  representative: { label: "Sales Representative", initials: "SR" },
  accountant: { label: "Accountant", initials: "AC" }
};

const pageCatalog = {
  dashboard: { title: "Dashboard", group: "Overview", icon: "⌂", description: "Role-specific operational summary" },
  "tenders-overview": { title: "Tenders overview", group: "Tenders & Operations", icon: "▤", description: "Tender progress and overview" },
  "all-tenders": { title: "All tenders", group: "Tenders & Operations", icon: "▤", description: "Search and manage tender records" },
  "add-tender": { title: "Add new tender", group: "Tenders & Operations", icon: "+", description: "Create a tender or practice record" },
  "tender-details": { title: "Tender details", group: "Tenders & Operations", icon: "▣", description: "Tender record and required components" },
  tenders: { title: "Tenders", group: "Tenders & Operations", icon: "▤", description: "Tender and practice workspace", navigationHidden: true },
  procurement: { title: "Procurement", group: "Tenders & Operations", icon: "⇄", description: "Purchasing requests and follow-up" },
  "price-comparison": { title: "Price comparison", group: "Tenders & Operations", icon: "⇄", description: "Compare recorded factory offers" },
  "submitted-offers": { title: "Submitted offers", group: "Tenders & Operations", icon: "▧", description: "Submitted tender offers" },
  inventory: { title: "Inventory dashboard", group: "Tenders & Operations", icon: "▦", description: "Stock balances, alerts, and warehouse activity" },
  "products-components": { title: "Products / components", group: "Inventory", icon: "▦", description: "Inventory product and tender component records" },
  "stock-overview": { title: "Stock overview", group: "Inventory", icon: "▤", description: "Current, available, quarantined, and damaged quantities" },
  "stock-in": { title: "Stock In", group: "Inventory", icon: "↓", description: "Purchases and factory replacements received into the warehouse" },
  "stock-out": { title: "Stock Out", group: "Inventory", icon: "↑", description: "Deliveries and defective factory returns from the warehouse" },
  "stock-movements": { title: "Stock movements", group: "Inventory", icon: "↕", description: "Traceable warehouse movement history" },
  "returns-management": { title: "Returns management", group: "Inventory", icon: "↩", description: "Receive, inspect, and follow up returned goods" },
  "damaged-products": { title: "Damaged products", group: "Inventory", icon: "⚠", description: "Defective and quarantined product records" },
  "stock-audit": { title: "Stock audit", group: "Inventory", icon: "✓", description: "Compare counted and recorded stock with traceable adjustments" },
  "inventory-item-details": { title: "Product details", group: "Inventory", icon: "▣", description: "Product record and stock movement history", navigationHidden: true },
  delivery: { title: "Delivery dashboard", group: "Delivery & Shipping", icon: "➤", description: "Delivery status overview" },
  "delivery-orders": { title: "Delivery orders", group: "Delivery & Shipping", icon: "▣", description: "Prepare and follow delivery orders" },
  representatives: { title: "Representatives", group: "Delivery & Shipping", icon: "◎", description: "Representative records" },
  assignments: { title: "Assignments", group: "Delivery & Shipping", icon: "⇄", description: "Who delivers what" },
  "shipment-details": { title: "Shipment details", group: "Delivery & Shipping", icon: "▣", description: "One delivery order", navigationHidden: true },
  "delivery-permits": { title: "Delivery permits", group: "Delivery & Shipping", icon: "▧", description: "Internal permit documents" },
  "delivery-supply-orders": { title: "Supply orders", group: "Delivery & Shipping", icon: "▧", description: "Internal supply order documents" },
  "delivery-confirmation": { title: "Delivery confirmation", group: "Delivery & Shipping", icon: "✓", description: "Recipient confirmation and proof" },
  "returns-collection": { title: "Returns collection", group: "Delivery & Shipping", icon: "↩", description: "Collect returned goods" },
  "customs-shipments": { title: "Customs shipments", group: "Delivery & Shipping", icon: "✈", description: "External shipments and clearance" },
  "delivery-history": { title: "Delivery history", group: "Delivery & Shipping", icon: "◴", description: "Finished deliveries" },
  "delivery-document": { title: "Document", group: "Delivery & Shipping", icon: "▧", description: "Printable document", navigationHidden: true },
  "assigned-orders": { title: "Assigned orders", group: "My Work", icon: "▣", description: "Orders assigned to the representative" },
  "purchase-requests": { title: "Purchase requests", group: "My Work", icon: "⇄", description: "Requests for components and products" },
  "purchase-request-details": { title: "Purchase request details", group: "Procurement", icon: "▣", description: "Linked purchase request, offers, purchase, and invoice", navigationHidden: true },
  "required-components": { title: "Required components", group: "Procurement", icon: "▦", description: "Components needed for tender and purchasing work" },
  returns: { title: "Returns", group: "My Work", icon: "↩", description: "Returned products and follow-up" },
  "activity-history": { title: "Activity history", group: "My Work", icon: "◴", description: "Activity history for assigned work" },
  suppliers: { title: "Suppliers / Factories", group: "Procurement", icon: "▧", description: "Demo supplier and factory directory" },
  "supplier-prices": { title: "Supplier price records", group: "Procurement", icon: "⇄", description: "Factory and supplier price offers" },
  "purchase-orders": { title: "Purchase orders", group: "Procurement", icon: "▣", description: "Supply orders and their separate progress" },
  "procurement-history": { title: "Procurement history", group: "Procurement", icon: "◴", description: "Recorded purchasing activity" },
  accounting: { title: "Accounting dashboard", group: "Accounting", icon: "▧", description: "Accounting overview" },
  "sales-invoices": { title: "Sales invoices", group: "Accounting", icon: "▧", description: "Invoices to organizations" },
  "purchase-invoices": { title: "Purchase invoices", group: "Accounting", icon: "▧", description: "Supplier invoices" },
  "return-invoices": { title: "Return invoices", group: "Accounting", icon: "↩", description: "Return credits" },
  "stock-invoices": { title: "Stock invoices", group: "Accounting", icon: "▦", description: "Company stock invoices" },
  "cash-in": { title: "Cash In", group: "Accounting", icon: "↓", description: "Money received" },
  "cash-out": { title: "Cash Out", group: "Accounting", icon: "↑", description: "Money paid" },
  "financial-transactions": { title: "Financial transactions", group: "Accounting", icon: "↕", description: "All transactions" },
  "payment-records": { title: "Payment records", group: "Accounting", icon: "✓", description: "Invoice payments" },
  "invoice-history": { title: "Invoice history", group: "Accounting", icon: "◴", description: "Audit history" },
  "cancelled-invoices": { title: "Cancelled invoices", group: "Accounting", icon: "×", description: "Cancelled invoices" },
  reconciliation: { title: "Financial reconciliation", group: "Accounting", icon: "⇄", description: "Compare records" },
  "invoice-details": { title: "Invoice", group: "Accounting", icon: "▧", description: "One invoice", navigationHidden: true },
  "monthly-summary": { title: "Monthly summary", group: "Finance", icon: "▥", description: "Monthly financial summary" },
  "company-budget": { title: "Company budget", group: "Finance", icon: "◷", description: "Budget and actual" },
  "budget-overview": { title: "Budget overview", group: "Finance", icon: "◷", description: "Budget and actual" },
  revenue: { title: "Revenue", group: "Finance", icon: "↓", description: "Invoiced revenue" },
  expenses: { title: "Expenses", group: "Finance", icon: "↑", description: "Operating expenses" },
  "profit-loss": { title: "Profit & Loss", group: "Finance", icon: "▥", description: "Profit statement" },
  "outstanding-payments": { title: "Outstanding payments", group: "Finance", icon: "◷", description: "Amounts still due" },
  payroll: { title: "Payroll", group: "Finance", icon: "◎", description: "Salary distribution" },
  reports: { title: "Reports dashboard", group: "Reports", icon: "▥", description: "Reports dashboard" },
  "report-monthly": { title: "Monthly reports", group: "Reports", icon: "▥", description: "Monthly reports" },
  "report-tenders": { title: "Tender reports", group: "Reports", icon: "▥", description: "Tender reports" },
  "report-procurement": { title: "Procurement reports", group: "Reports", icon: "▥", description: "Procurement reports" },
  "report-inventory": { title: "Inventory reports", group: "Reports", icon: "▥", description: "Inventory reports" },
  "report-returns": { title: "Returns reports", group: "Reports", icon: "▥", description: "Returns reports" },
  "report-delivery": { title: "Delivery reports", group: "Reports", icon: "▥", description: "Delivery reports" },
  "report-financial": { title: "Financial reports", group: "Reports", icon: "▥", description: "Financial reports" },
  "report-cash": { title: "Cash In / Out reports", group: "Reports", icon: "▥", description: "Cash In / Out reports" },
  "report-profit": { title: "Profit & Loss reports", group: "Reports", icon: "▥", description: "Profit & Loss reports" }
};

// These are proposed starting permissions; confirm them with the company.
const rolePageAccess = {
  owner: ["dashboard", "tenders-overview", "inventory", "stock-overview", "stock-movements", "stock-audit", "inventory-item-details", "delivery", "delivery-history", "shipment-details", "delivery-document", "monthly-summary", "company-budget", "revenue", "expenses", "profit-loss", "outstanding-payments", "payroll", "invoice-history", "cancelled-invoices", "invoice-details", "reports", "report-monthly", "report-tenders", "report-procurement", "report-inventory", "report-returns", "report-delivery", "report-financial", "report-cash", "report-profit"],
  manager: ["dashboard", "tenders", "tenders-overview", "all-tenders", "add-tender", "tender-details", "required-components", "price-comparison", "submitted-offers", "procurement", "purchase-requests", "purchase-request-details", "suppliers", "supplier-prices", "purchase-orders", "purchase-invoices", "procurement-history", "inventory", "products-components", "stock-overview", "stock-in", "stock-out", "stock-movements", "returns-management", "damaged-products", "stock-audit", "inventory-item-details", "delivery", "delivery-orders", "representatives", "assignments", "shipment-details", "delivery-permits", "delivery-supply-orders", "delivery-confirmation", "returns-collection", "customs-shipments", "delivery-history", "delivery-document", "budget-overview", "reports", "report-tenders", "report-procurement", "report-inventory", "report-returns", "report-delivery"],
  representative: ["dashboard", "assigned-orders", "purchase-requests", "purchase-request-details", "required-components", "price-comparison", "supplier-prices", "purchase-orders", "purchase-invoices", "stock-overview", "stock-out", "stock-movements", "returns-management", "inventory-item-details", "delivery-orders", "shipment-details", "delivery-confirmation", "returns-collection", "delivery-history", "delivery-document", "activity-history"],
  accountant: ["dashboard", "accounting", "sales-invoices", "purchase-invoices", "return-invoices", "stock-invoices", "cash-in", "cash-out", "financial-transactions", "payment-records", "invoice-history", "cancelled-invoices", "reconciliation", "invoice-details", "monthly-summary", "company-budget", "revenue", "expenses", "profit-loss", "outstanding-payments", "payroll", "delivery-history", "shipment-details", "delivery-document", "stock-overview", "stock-movements", "inventory-item-details", "reports", "report-financial", "report-cash", "report-profit"]
};

function getRoleNavigation(roleId) {
  const allowedPages = rolePageAccess[roleId] || [];
  const pages = allowedPages.filter((pageId) => !pageCatalog[pageId]?.navigationHidden).map((pageId) => ({ id: pageId, ...pageCatalog[pageId] }));
  // Keep pages of the same group together, so each sidebar heading appears once.
  const groups = [...new Set(pages.map((page) => page.group))];
  return pages.sort((first, second) => groups.indexOf(first.group) - groups.indexOf(second.group));
}

function canAccessPage(roleId, pageId) {
  return Boolean(rolePageAccess[roleId]?.includes(pageId) && pageCatalog[pageId]);
}

Object.assign(window.ERP, { roles, pageCatalog, rolePageAccess, getRoleNavigation, canAccessPage });
})();
