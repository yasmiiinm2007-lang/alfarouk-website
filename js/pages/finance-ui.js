// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { paymentMethodLabels } = window.ESTS;
const { localToday } = window.ESTS;
const { createElement } = window.ESTS;
const { addPageHeader, formatDemoMoney, makeButton, makePanel, renderDataTable } = window.ESTS;

// Small pieces shared by the accounting and finance pages.

const errorMessages = {
  "accountant-only": "Only the accountant can change financial records.", "not-found": "The record was not found or is already cancelled.",
  "invalid-quantity": "The quantity must be a whole number within the allowed amount.", "invalid-amount": "Enter a valid amount above zero.",
  "invalid-date": "Check the date: not in the future and not before the original invoice.", "number-exists": "This invoice number is already used.",
  "already-invoiced": "That purchase already has an active invoice.", "required-fields": "Complete all required fields.",
  "not-creditable": "This return no longer needs a return invoice.", "reason-required": "Enter a reason.",
  "amount-locked": "The amount cannot change while payments or return invoices are linked.", "no-changes": "Nothing was changed.",
  "has-linked-records": "Cancel the linked payments, refunds, or return invoices first.", "duplicate": "This record already exists.",
  "reference-required": "Bank transfers and cheques need a reference number.", "invoice-required": "Choose the invoice this payment belongs to.",
  "exceeds-balance": "The amount is more than what is still due.", "use-payroll": "Record salaries from the Payroll page.",
  "storage-unavailable": "Browser storage could not save this change."
};

const methodOptions = Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }));

function toOptions(labels) {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

// Shows the result. Returning false keeps the form open so the user can correct it.
function report(context, result, success) {
  if (!result.ok) {
    context.toast(errorMessages[result.reason] || "The action could not be completed.");
    return false;
  }
  context.toast(success);
  context.refresh();
  return true;
}

function twoLines(first, second) {
  const cell = createElement("span");
  cell.append(createElement("strong", "", first), createElement("small", "", second));
  return cell;
}

function actionGroup(buttons) {
  const group = createElement("div", "table-actions");
  for (const [label, onClick] of buttons) group.append(makeButton(label, onClick, "table-action"));
  return group;
}

function statCards(container, cards) {
  const grid = createElement("section", "workflow-card-grid finance-cards");
  for (const [label, value, note] of cards) {
    const card = createElement("article", "workflow-stat-card");
    card.append(createElement("span", "", label), createElement("strong", "", typeof value === "number" ? formatDemoMoney(value) : value));
    if (note) card.append(createElement("p", "", note));
    grid.append(card);
  }
  container.append(grid);
}

function addTable(container, title, subtitle, rows, columns, options = {}) {
  const panel = makePanel(title, subtitle);
  renderDataTable({ container: panel, rows, columns, pageSize: 8, ...options });
  container.append(panel);
}

function selectedMonth(context) {
  return context.params.get("month") || localToday().slice(0, 7);
}

// Page header with a month picker.
function monthHeader(context, title, subtitle) {
  const label = createElement("label", "month-picker", "Month ");
  const input = createElement("input", "text-input");
  input.type = "month";
  input.value = selectedMonth(context);
  input.addEventListener("change", () => context.navigate(context.pageId, { month: input.value }));
  label.append(input);
  addPageHeader(context.container, title, subtitle, [label]);
}

Object.assign(window.ESTS, { methodOptions, toOptions, report, twoLines, actionGroup, statCards, addTable, selectedMonth, monthHeader });
})();
