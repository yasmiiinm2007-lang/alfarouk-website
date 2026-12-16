// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { demoAccounts } = window.ESTS;
const { budgetLineLabels, categoryLabels, expenseTypeLabels, paymentMethodLabels, samplePayrollEmployees, transactionCategories } = window.ESTS;
const { saveWorkflowData } = window.ESTS;
const { getDeliveryData } = window.ESTS;
const { creditableReturns, getInvoice, getInvoices, invoiceBalance, money, paidAmount, uninvoicedQuantity } = window.ESTS;
const { createId, localToday } = window.ESTS;

// Saving rules for invoices, payments, budget, payroll, and reconciliation. Nothing is ever deleted.

function getAccountingData() {
  const data = getDeliveryData();
  data.invoices ||= [];
  data.transactions ||= [];
  data.invoiceAudit ||= [];
  data.budgets ||= [];
  data.payroll ||= [];
  data.reconciliations ||= [];
  data.financeSettings ||= { useAverageCost: false };
  return data;
}

function fail(reason) {
  return { ok: false, reason };
}

function save(data, value) {
  return saveWorkflowData(data) ? { ok: true, value } : fail("storage-unavailable");
}

function isAccountant(actorId) {
  return demoAccounts.find((entry) => entry.id === actorId)?.roleId === "accountant";
}

function text(value) {
  return String(value || "").trim();
}

function validDate(date) {
  return Boolean(date) && date <= localToday();
}

function positive(value) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

function nextNumber(prefix, count) {
  return `${prefix}-DEMO-${String(count + 1).padStart(3, "0")}`;
}

function numberTaken(data, number) {
  return getInvoices(data).some((entry) => entry.number.toLowerCase() === number.toLowerCase());
}

// One line in the audit history. Also copied to the company activity list.
function addAudit(data, actorId, reference, action, { previousValue = "", newValue = "", reason = "" } = {}) {
  data.invoiceAudit ||= [];
  data.invoiceAudit.unshift({ id: createId("audit"), reference, action, previousValue, newValue, userId: actorId, at: new Date().toISOString(), reason });
  data.activityHistory.unshift({ id: createId("activity"), actorId, action: `${action} · ${reference}`, createdAt: new Date().toISOString() });
}

/* ---------- invoices ---------- */

function createSalesInvoice(fields, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const delivery = data.deliveryOrders.find((entry) => entry.id === fields.deliveryOrderId);
  if (!delivery) return fail("not-found");
  const quantity = Number(fields.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > uninvoicedQuantity(data, delivery)) return fail("invalid-quantity");
  if (!positive(fields.unitPrice)) return fail("invalid-amount");
  if (!validDate(fields.date)) return fail("invalid-date");
  const number = text(fields.number) || nextNumber("SINV", data.invoices.filter((entry) => entry.type === "sales").length);
  if (numberTaken(data, number)) return fail("number-exists");
  const component = data.components.find((entry) => entry.id === delivery.componentId);
  const invoice = {
    id: createId("invoice"), type: "sales", number, date: fields.date, category: "sales",
    tenderId: delivery.tenderId, supplyOrderId: delivery.supplyOrderId, deliveryOrderId: delivery.id, componentId: delivery.componentId,
    partyName: delivery.organization, items: [{ description: component?.name || "Components", quantity, unitPrice: money(fields.unitPrice) }],
    amount: money(quantity * fields.unitPrice), paymentMethod: fields.paymentMethod || "", notes: text(fields.notes),
    attachmentNames: fields.attachmentNames || [], cancelled: false
  };
  data.invoices.unshift(invoice);
  addAudit(data, actorId, number, "Created sales invoice", { newValue: `EGP ${invoice.amount}` });
  return save(data, invoice);
}

// A purchase invoice typed by the accountant: company stock, or a replacement for a cancelled one.
function createPurchaseInvoice(fields, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const purchase = data.purchases.find((entry) => entry.id === fields.purchaseId);
  if (purchase && data.purchaseInvoices.some((entry) => entry.purchaseId === purchase.id && !entry.cancelled)) return fail("already-invoiced");
  const supplierId = purchase?.supplierId || fields.supplierId;
  if (!data.suppliers.some((entry) => entry.id === supplierId)) return fail("required-fields");
  const quantity = Number(fields.quantity);
  const number = text(fields.number);
  if (!number || !text(fields.description)) return fail("required-fields");
  if (!Number.isInteger(quantity) || quantity < 1) return fail("invalid-quantity");
  if (!positive(fields.unitPrice)) return fail("invalid-amount");
  if (!validDate(fields.date)) return fail("invalid-date");
  if (!["purchase-delivery", "company-stock"].includes(fields.category)) return fail("required-fields");
  if (numberTaken(data, number)) return fail("number-exists");
  const invoice = {
    id: createId("purchase-invoice"), invoiceNumber: number, invoiceDate: fields.date, category: fields.category,
    purchaseId: purchase?.id || "", purchaseRequestId: purchase?.purchaseRequestId || "", componentId: purchase?.componentId || "",
    tenderId: purchase?.tenderId || "", supplyOrderId: purchase?.supplyOrderId || "", supplierId,
    items: [{ description: text(fields.description), quantity, unitPrice: money(fields.unitPrice) }],
    amount: money(quantity * fields.unitPrice), paymentMethod: fields.paymentMethod || "", notes: text(fields.notes),
    attachmentNames: fields.attachmentNames || [], accountingStatus: "received", cancelled: false
  };
  data.purchaseInvoices.unshift(invoice);
  addAudit(data, actorId, number, "Created purchase invoice", { newValue: `EGP ${invoice.amount}` });
  return save(data, invoice);
}

// The price comes from the original invoice, so it cannot be typed differently.
function createReturnInvoice(fields, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const choice = creditableReturns(data).find((entry) => entry.record.id === fields.returnRecordId && entry.original.id === fields.originalInvoiceId);
  if (!choice) return fail("not-creditable");
  const quantity = Number(fields.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > choice.quantity) return fail("invalid-quantity");
  if (!validDate(fields.date) || fields.date < choice.original.date) return fail("invalid-date");
  const number = nextNumber("RINV", data.invoices.filter((entry) => entry.type === "return").length);
  const { original } = choice;
  const unitPrice = original.items[0].unitPrice;
  const invoice = {
    id: createId("invoice"), type: "return", returnType: choice.returnType, number, date: fields.date, category: "returned",
    originalInvoiceId: original.id, returnRecordId: choice.record.id, tenderId: original.tenderId || "",
    supplyOrderId: original.supplyOrderId || "", deliveryOrderId: original.deliveryOrderId || "", componentId: original.componentId || "",
    partyName: original.partyName, items: [{ description: original.items[0].description, quantity, unitPrice }],
    amount: money(quantity * unitPrice), paymentMethod: "", notes: text(fields.notes), attachmentNames: [], cancelled: false
  };
  data.invoices.unshift(invoice);
  addAudit(data, actorId, number, "Created return invoice", { newValue: `EGP ${invoice.amount} against ${original.number}` });
  return save(data, invoice);
}

// Sales and return invoices are stored as they are; purchase invoices use older field names.
function findStored(data, invoiceId) {
  return data.invoices.find((entry) => entry.id === invoiceId) || data.purchaseInvoices.find((entry) => entry.id === invoiceId);
}

function hasLinkedRecords(data, invoiceId) {
  return paidAmount(data, invoiceId) > 0 || data.invoices.some((entry) => entry.originalInvoiceId === invoiceId && !entry.cancelled);
}

function updateInvoice(invoiceId, fields, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const invoice = getInvoice(data, invoiceId);
  if (!invoice || invoice.cancelled) return fail("not-found");
  if (!text(fields.reason)) return fail("reason-required");
  const stored = findStored(data, invoiceId);
  // Older purchase invoices have no category field yet; start from the value shown on screen.
  if (invoice.type === "purchase") stored.category ||= invoice.category;
  const changes = [];
  const change = (key, label, value, shownBefore = stored[key], shownAfter = value) => {
    if (String(stored[key] ?? "") === String(value)) return;
    changes.push({ label, previousValue: String(shownBefore || "—"), newValue: String(shownAfter || "—") });
    stored[key] = value;
  };

  const dateKey = invoice.type === "purchase" ? "invoiceDate" : "date";
  if (!validDate(fields.date)) return fail("invalid-date");
  const amount = money(fields.amount);
  if (!positive(amount)) return fail("invalid-amount");
  // Changing money under existing payments or returns would break their totals.
  if (amount !== money(invoice.amount) && (invoice.type === "return" || hasLinkedRecords(data, invoiceId))) return fail("amount-locked");
  if (invoice.type === "purchase" && !["purchase-delivery", "company-stock"].includes(fields.category)) return fail("required-fields");

  change(dateKey, "date", fields.date);
  if (invoice.type === "purchase") {
    change("category", "category", fields.category, categoryLabels[invoice.category], categoryLabels[fields.category]);
  }
  change("paymentMethod", "payment method", fields.paymentMethod || "", paymentMethodLabels[stored.paymentMethod], paymentMethodLabels[fields.paymentMethod]);
  change("notes", "notes", text(fields.notes));
  if (amount !== money(invoice.amount)) {
    stored.items = [{ ...invoice.items[0], unitPrice: money(amount / invoice.items[0].quantity) }];
    change("amount", "amount", amount);
  }
  if (!changes.length) return fail("no-changes");
  for (const entry of changes) {
    addAudit(data, actorId, invoice.number, `Changed ${entry.label}`, { previousValue: entry.previousValue, newValue: entry.newValue, reason: text(fields.reason) });
  }
  return save(data, stored);
}

function cancelInvoice(invoiceId, reason, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const invoice = getInvoice(data, invoiceId);
  if (!invoice || invoice.cancelled) return fail("not-found");
  if (!text(reason)) return fail("reason-required");
  if (hasLinkedRecords(data, invoiceId)) return fail("has-linked-records");
  const stored = findStored(data, invoiceId);
  stored.cancelled = true;
  stored.cancelledAt = new Date().toISOString();
  addAudit(data, actorId, invoice.number, "Cancelled invoice", { previousValue: `Active · EGP ${invoice.amount}`, newValue: "Cancelled", reason: text(reason) });
  return save(data, stored);
}

/* ---------- money in and out ---------- */

// Adds a transaction to data without saving, so payroll can reuse it.
function addTransaction(data, fields, actorId) {
  const category = transactionCategories[fields.category];
  if (!category) return fail("required-fields");
  if (fields.operationKey && data.transactions.some((entry) => entry.operationKey === fields.operationKey)) return fail("duplicate");
  const amount = money(fields.amount);
  if (!positive(amount)) return fail("invalid-amount");
  if (!validDate(fields.date)) return fail("invalid-date");
  if (!paymentMethodLabels[fields.method]) return fail("required-fields");
  if (["bank-transfer", "cheque"].includes(fields.method) && !text(fields.reference)) return fail("reference-required");

  let invoice = null;
  if (category.invoiceType) {
    invoice = getInvoice(data, fields.invoiceId);
    if (!invoice || invoice.cancelled || invoice.type !== category.invoiceType) return fail("invoice-required");
    if (category.returnType) {
      if (invoice.returnType !== category.returnType) return fail("invoice-required");
      if (amount > refundDue(data, invoice)) return fail("exceeds-balance");
    } else if (amount > invoiceBalance(data, invoice)) return fail("exceeds-balance");
  } else if (!text(fields.description)) return fail("required-fields");
  if (fields.category === "expense" && !expenseTypeLabels[fields.expenseType]) return fail("required-fields");

  const prefix = category.direction === "in" ? "CIN" : "COUT";
  const transaction = {
    id: createId("transaction"), number: nextNumber(prefix, data.transactions.filter((entry) => entry.direction === category.direction).length),
    direction: category.direction, category: fields.category, expenseType: fields.category === "expense" ? fields.expenseType : "",
    amount, date: fields.date, method: fields.method, reference: text(fields.reference), invoiceId: invoice?.id || "",
    tenderId: invoice?.tenderId || "", description: text(fields.description), status: "active",
    operationKey: fields.operationKey || "", createdById: actorId
  };
  data.transactions.unshift(transaction);
  addAudit(data, actorId, invoice?.number || transaction.number, category.direction === "in" ? "Recorded Cash In" : "Recorded Cash Out", { newValue: `${transaction.number} · EGP ${amount}` });
  return { ok: true, value: transaction };
}

// A refund can only return money that was actually overpaid on the original invoice.
function refundDue(data, returnInvoice) {
  const original = getInvoice(data, returnInvoice.originalInvoiceId);
  if (!original) return 0;
  return Math.max(0, Math.min(-invoiceBalance(data, original), returnInvoice.amount - paidAmount(data, returnInvoice.id)));
}

function recordTransaction(fields, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  if (fields.category === "salary") return fail("use-payroll");
  const result = addTransaction(data, fields, actorId);
  return result.ok ? save(data, result.value) : result;
}

function cancelTransaction(transactionId, reason, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const transaction = data.transactions.find((entry) => entry.id === transactionId);
  if (!transaction || transaction.status === "cancelled") return fail("not-found");
  if (!text(reason)) return fail("reason-required");
  const invoice = transaction.invoiceId ? getInvoice(data, transaction.invoiceId) : null;
  // A refund depends on an earlier payment, so the refund must be cancelled first.
  if (invoice && invoice.type !== "return" && data.invoices.some((note) => note.originalInvoiceId === invoice.id && paidAmount(data, note.id) > 0)) return fail("has-linked-records");
  transaction.status = "cancelled";
  const salary = data.payroll.find((entry) => entry.transactionId === transaction.id);
  if (salary) salary.transactionId = "";
  addAudit(data, actorId, invoice?.number || transaction.number, "Cancelled transaction", { previousValue: `${transaction.number} · EGP ${transaction.amount}`, newValue: "Cancelled", reason: text(reason) });
  return save(data, transaction);
}

/* ---------- budget, payroll, settings, reconciliation ---------- */

function saveBudget(month, line, amount, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  if (!/^\d{4}-\d{2}$/.test(month) || !budgetLineLabels[line] || !(Number(amount) >= 0) || amount === "") return fail("invalid-amount");
  let budget = data.budgets.find((entry) => entry.month === month && entry.line === line);
  const previous = budget?.amount;
  if (!budget) {
    budget = { id: createId("budget"), month, line };
    data.budgets.push(budget);
  }
  budget.amount = money(amount);
  addAudit(data, actorId, `Budget ${month} ${budgetLineLabels[line]}`, "Set budget", { previousValue: previous === undefined ? "" : `EGP ${previous}`, newValue: `EGP ${budget.amount}` });
  return save(data, budget);
}

function addSalary(fields, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  if (!/^\d{4}-\d{2}$/.test(fields.month) || !samplePayrollEmployees.some((entry) => entry.id === fields.employeeId)) return fail("required-fields");
  if (!positive(fields.amount)) return fail("invalid-amount");
  if (data.payroll.some((entry) => entry.month === fields.month && entry.employeeId === fields.employeeId)) return fail("duplicate");
  const salary = { id: createId("salary"), month: fields.month, employeeId: fields.employeeId, amount: money(fields.amount), transactionId: "" };
  data.payroll.unshift(salary);
  addAudit(data, actorId, `Payroll ${salary.month}`, "Added salary line", { newValue: `EGP ${salary.amount}` });
  return save(data, salary);
}

function paySalary(salaryId, fields, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const salary = data.payroll.find((entry) => entry.id === salaryId);
  if (!salary || salary.transactionId) return fail("duplicate");
  const employee = samplePayrollEmployees.find((entry) => entry.id === salary.employeeId);
  const result = addTransaction(data, { ...fields, category: "salary", amount: salary.amount, description: `Salary ${salary.month} · ${employee?.name}` }, actorId);
  if (!result.ok) return result;
  salary.transactionId = result.value.id;
  return save(data, salary);
}

function saveFinanceSettings(useAverageCost, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  const previous = data.financeSettings.useAverageCost ? "Average purchase cost" : "Not configured";
  data.financeSettings.useAverageCost = Boolean(useAverageCost);
  addAudit(data, actorId, "Profit settings", "Changed cost definition", { previousValue: previous, newValue: useAverageCost ? "Average purchase cost" : "Not configured" });
  return save(data, data.financeSettings);
}

// Compares recorded money with a counted cash box or bank statement. It never changes any record.
function saveReconciliation(fields, recordedNet, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  if (!paymentMethodLabels[fields.method] || !/^\d{4}-\d{2}$/.test(fields.month) || fields.actualNet === "") return fail("required-fields");
  const record = {
    id: createId("reconciliation"), month: fields.month, method: fields.method, recordedNet: money(recordedNet), actualNet: money(fields.actualNet),
    difference: money(fields.actualNet - recordedNet), notes: text(fields.notes), userId: actorId, date: localToday()
  };
  data.reconciliations.unshift(record);
  addAudit(data, actorId, `Reconciliation ${record.month}`, "Recorded reconciliation", { newValue: `Difference EGP ${record.difference}` });
  return save(data, record);
}


function receiveMonthlyProfit(month, amount, date, actorId) {
  const data = getAccountingData();
  data.monthlyProfits = data.monthlyProfits || [];
  if (actorId !== "demo-owner") return fail("owner-only");
  if (!/^\d{4}-\d{2}$/.test(month) || !date) return fail("required-fields");
  let entry = data.monthlyProfits.find((item) => item.month === month);
  if (!entry) {
    entry = { id: createId("profit-receipt"), month, amount: money(amount), received: true, receivedDate: date };
    data.monthlyProfits.unshift(entry);
  } else {
    entry.amount = money(amount);
    entry.received = true;
    entry.receivedDate = date;
  }
  return save(data, entry);
}

function distributeSalary(salaryId, distributed, date, actorId) {
  const data = getAccountingData();
  if (actorId !== "demo-manager") return fail("manager-only");
  const salary = data.payroll.find((entry) => entry.id === salaryId);
  if (!salary) return fail("not-found");
  salary.distributed = distributed === "yes";
  salary.distributedDate = distributed === "yes" ? (date || localToday()) : "";
  return save(data, salary);
}

function setInvoicePaymentStatus(invoiceId, paymentStatus, actorId) {
  const data = getAccountingData();
  if (!isAccountant(actorId)) return fail("accountant-only");
  if (!["paid", "unpaid"].includes(paymentStatus)) return fail("required-fields");
  const invoice = getInvoice(data, invoiceId);
  if (!invoice || invoice.cancelled) return fail("not-found");
  const previous = invoice.paymentStatus || "unpaid";
  invoice.paymentStatus = paymentStatus;
  addAudit(data, actorId, invoice.number, "Updated payment status", { previousValue: previous, newValue: paymentStatus });
  return save(data, invoice);
}

Object.assign(window.ESTS, { getAccountingData, addAudit, createSalesInvoice, createPurchaseInvoice, createReturnInvoice, updateInvoice, cancelInvoice, refundDue, recordTransaction, cancelTransaction, saveBudget, addSalary, paySalary, distributeSalary, receiveMonthlyProfit, setInvoicePaymentStatus, saveFinanceSettings, saveReconciliation });
})();
