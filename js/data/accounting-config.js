// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};

// Editable lists. They are proposed values until the company confirms them.
const invoiceTypeLabels = { sales: "Sales invoice", purchase: "Purchase invoice", return: "Return invoice" };

const categoryLabels = {
  sales: "Sales to organization", "purchase-delivery": "Purchased for delivery",
  "company-stock": "Company stock", returned: "Returned products"
};

const paymentMethodLabels = { cash: "Cash", "bank-transfer": "Bank transfer", cheque: "Bank cheque", advance: "Advance payment" };

const invoiceStatusLabels = {
  unpaid: "Unpaid", "partially-paid": "Partially paid", paid: "Paid", "credit-due": "Credit due", issued: "Issued", cancelled: "Cancelled"
};

// direction "in" = money received, "out" = money paid. invoiceType = which invoice the payment settles.
const transactionCategories = {
  "customer-payment": { label: "Payment from organization", direction: "in", invoiceType: "sales" },
  "supplier-refund": { label: "Refund from factory", direction: "in", invoiceType: "return", returnType: "factory" },
  "other-income": { label: "Other money received", direction: "in" },
  "supplier-payment": { label: "Payment to factory / supplier", direction: "out", invoiceType: "purchase" },
  "customer-refund": { label: "Refund to organization", direction: "out", invoiceType: "return", returnType: "customer" },
  expense: { label: "Company expense", direction: "out" },
  salary: { label: "Salary payment", direction: "out" }
};

const expenseTypeLabels = { rent: "Rent", transport: "Transport", utilities: "Utilities", office: "Office supplies", other: "Other" };

// Budget lines the accountant can plan for each month.
const budgetLineLabels = { "supplier-payment": "Payments to factories", salary: "Salaries", ...expenseTypeLabels };

// Sample payroll names. No real employee data.
const samplePayrollEmployees = [
  { id: "demo-manager", name: "Responsible Manager (sample)" },
  { id: "demo-representative", name: "Sales Representative (sample)" },
  { id: "sample-representative-b", name: "Sample Representative B" },
  { id: "demo-accountant", name: "Accountant (sample)" }
];

Object.assign(window.ERP, { invoiceTypeLabels, categoryLabels, paymentMethodLabels, invoiceStatusLabels, transactionCategories, expenseTypeLabels, budgetLineLabels, samplePayrollEmployees });
})();
