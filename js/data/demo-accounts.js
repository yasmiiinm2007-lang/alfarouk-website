// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};

// These accounts are sample data for frontend demonstrations only.
const demoAccounts = [
  { id: "demo-owner", username: "owner@alfarouk.demo", password: "OwnerDemo2026!", fullName: "Company Owner", roleId: "owner" },
  { id: "demo-manager", username: "manager@alfarouk.demo", password: "ManagerDemo2026!", fullName: "General Manager", roleId: "manager" },
  { id: "demo-representative", username: "representative@alfarouk.demo", password: "RepDemo2026!", fullName: "Sales Representative", roleId: "representative" },
  { id: "demo-accountant", username: "accountant@alfarouk.demo", password: "AccountantDemo2026!", fullName: "Accountant", roleId: "accountant" }
];

Object.assign(window.ESTS, { demoAccounts });
})();
