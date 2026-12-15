// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};

// Module names and availability are kept separate from the page layout.
// A future phase can connect each module to its own page and permissions.
const modules = [
  { id: "dashboard", name: "Dashboard", group: "Overview", symbol: "⌂", status: "available" },
  { id: "tenders", name: "Tenders & Practices", group: "Operations", symbol: "▤", status: "available" },
  { id: "procurement", name: "Procurement", group: "Operations", symbol: "⇄", status: "available" },
  { id: "inventory", name: "Inventory & Warehouse", group: "Operations", symbol: "▦", status: "available" },
  { id: "delivery", name: "Delivery & Shipping", group: "Operations", symbol: "➤", status: "available" },
  { id: "accounting", name: "Accounting", group: "Finance", symbol: "▧", status: "available" },
  { id: "finance", name: "Financial Management", group: "Finance", symbol: "◷", status: "available" },
  { id: "reports", name: "Reports & Analytics", group: "Insights & Admin", symbol: "▥", status: "available" },
  { id: "auth-users", name: "Authentication & User Management", group: "Insights & Admin", symbol: "◎", status: "available" },
  { id: "audit", name: "Activity History", group: "Insights & Admin", symbol: "◴", status: "available" }
];

Object.assign(window.ERP, { modules });
})();
