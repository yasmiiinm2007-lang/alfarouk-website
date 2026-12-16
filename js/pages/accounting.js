// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { categoryLabels, expenseTypeLabels, invoiceStatusLabels, invoiceTypeLabels, paymentMethodLabels, transactionCategories } = window.ESTS;
const { cancelInvoice, cancelTransaction, createPurchaseInvoice, createReturnInvoice, createSalesInvoice, getAccountingData, recordTransaction, refundDue, saveReconciliation, updateInvoice } = window.ESTS;
const { markInvoiceReceived } = window.ESTS;
const { activeTransactions, creditableReturns, getInvoice, getInvoices, inMonth, invoiceBalance, invoiceStatus, money, monthlySummary, outstanding, paidAmount, uninvoicedQuantity } = window.ESTS;
const { createId, localToday } = window.ESTS;
const { createElement, showConfirmDialog, showFormDialog } = window.ESTS;
const { warehouseText } = window.ESTS;
const { actionGroup, addTable, methodOptions, report, selectedMonth, statCards, toOptions, twoLines } = window.ESTS;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel, makeStatusBadge } = window.ESTS;

const userName = (id) => ({ "demo-owner": "Company Owner", "demo-manager": "General Manager", "demo-representative": "Sales Representative", "demo-accountant": "Accountant" })[id] || id;
const statusClass = { unpaid: "pending", paid: "completed", cancelled: "cancelled" };
const isAccountant = (context) => context.user.roleId === "accountant";

function invoiceBadge(status) {
  return makeStatusBadge(statusClass[status], invoiceStatusLabels[status]);
}

/* ---------- invoice forms ---------- */

function showSalesForm(context) {
  const { data, user } = context;
  const ready = data.deliveryOrders.filter((delivery) => uninvoicedQuantity(data, delivery) > 0);
  if (!ready.length) { context.toast("No confirmed delivery is waiting for a sales invoice."); return; }
  showFormDialog({
    title: "New sales invoice",
    description: "Only quantities the organization kept can be invoiced. Type the agreed unit price from the bid. The system adds no tax.",
    fields: [
      { name: "deliveryOrderId", wide: true, label: "Confirmed delivery", type: "select", required: true, value: ready[0].id, options: ready.map((delivery) => ({ value: delivery.id, label: `${delivery.deliveryNumber} · ${delivery.organization} · ${uninvoicedQuantity(data, delivery)} to invoice` })) },
      { name: "quantity", label: "Quantity", type: "number", min: "1", step: "1", required: true, value: uninvoicedQuantity(data, ready[0]) },
      { name: "unitPrice", label: "Unit price (EGP)", type: "number", min: "0.01", step: "0.01", required: true },
      { name: "number", label: "Invoice number (blank = automatic)" },
      { name: "date", label: "Invoice date", type: "date", required: true, value: localToday() },
      { name: "paymentMethod", label: "Expected payment method", type: "select", placeholder: "Not decided", options: methodOptions },
      { name: "attachmentNames", label: "Attachment (name only)", type: "file" },
      { name: "notes", wide: true, label: "Notes", type: "textarea" }
    ],
    submitLabel: "Create sales invoice",
    onSubmit: (values) => report(context, createSalesInvoice(values, user.id), "Sales invoice created.")
  });
}

function showPurchaseForm(context) {
  const { data, user } = context;
  const replaceable = data.purchases.filter((purchase) => !data.purchaseInvoices.some((invoice) => invoice.purchaseId === purchase.id && !invoice.cancelled));
  showFormDialog({
    title: "New purchase invoice",
    description: "Invoices from procurement appear automatically. Use this for company stock, or to replace a cancelled invoice. It does not change warehouse stock.",
    fields: [
      { name: "number", label: "Supplier invoice number", required: true },
      { name: "date", label: "Invoice date", type: "date", required: true, value: localToday() },
      { name: "category", label: "Category", type: "select", required: true, value: "company-stock", options: ["company-stock", "purchase-delivery"].map((value) => ({ value, label: categoryLabels[value] })) },
      { name: "purchaseId", label: "Replaces invoice of purchase", type: "select", placeholder: "Not linked to a purchase", options: replaceable.map((purchase) => ({ value: purchase.id, label: purchase.id })) },
      { name: "supplierId", label: "Supplier (if not linked)", type: "select", value: data.suppliers[0]?.id, options: data.suppliers.map((entry) => ({ value: entry.id, label: entry.name })) },
      { name: "description", label: "Item", required: true },
      { name: "quantity", label: "Quantity", type: "number", min: "1", step: "1", required: true, value: 1 },
      { name: "unitPrice", label: "Unit price (EGP)", type: "number", min: "0.01", step: "0.01", required: true },
      { name: "paymentMethod", label: "Expected payment method", type: "select", placeholder: "Not decided", options: methodOptions },
      { name: "attachmentNames", label: "Attachment (name only)", type: "file" },
      { name: "notes", wide: true, label: "Notes", type: "textarea" }
    ],
    submitLabel: "Create purchase invoice",
    onSubmit: (values) => report(context, createPurchaseInvoice(values, user.id), "Purchase invoice created.")
  });
}

function showReturnForm(context) {
  const choices = creditableReturns(context.data);
  if (!choices.length) { context.toast("No return needs a return invoice. Units returned before invoicing are never billed."); return; }
  showFormDialog({
    title: "New return invoice",
    description: "The unit price is copied from the original invoice.",
    fields: [
      { name: "choice", wide: true, label: "Return and original invoice", type: "select", required: true, value: "0", options: choices.map((choice, index) => ({ value: String(index), label: `${choice.number} (${choice.returnType}) against ${choice.original.number} · up to ${choice.quantity}` })) },
      { name: "quantity", label: "Quantity", type: "number", min: "1", step: "1", required: true, value: choices[0].quantity },
      { name: "date", label: "Invoice date", type: "date", required: true, value: localToday() },
      { name: "notes", wide: true, label: "Notes", type: "textarea" }
    ],
    submitLabel: "Create return invoice",
    onSubmit(values) {
      const choice = choices[Number(values.choice)];
      const fields = { ...values, returnRecordId: choice.record.id, originalInvoiceId: choice.original.id };
      return report(context, createReturnInvoice(fields, context.user.id), "Return invoice created.");
    }
  });
}

function showEditForm(context, invoice) {
  showFormDialog({
    title: `Edit ${invoice.number}`,
    description: "Every changed value is written to the invoice history.",
    fields: [
      { name: "date", label: "Invoice date", type: "date", required: true, value: invoice.date },
      { name: "amount", label: "Amount (EGP)", type: "number", min: "0.01", step: "0.01", required: true, value: invoice.amount },
      ...(invoice.type === "purchase" ? [{ name: "category", label: "Category", type: "select", value: invoice.category, options: ["purchase-delivery", "company-stock"].map((value) => ({ value, label: categoryLabels[value] })) }] : []),
      { name: "paymentMethod", label: "Expected payment method", type: "select", placeholder: "Not decided", value: invoice.paymentMethod || "", options: methodOptions },
      { name: "notes", wide: true, label: "Notes", type: "textarea", value: invoice.notes || "" },
      { name: "reason", wide: true, label: "Reason for the change", type: "textarea", required: true }
    ],
    submitLabel: "Save changes",
    onSubmit: (values) => report(context, updateInvoice(invoice.id, values, context.user.id), "Invoice updated.")
  });
}

function showReasonForm(context, title, description, save, success) {
  showFormDialog({
    title, description,
    fields: [{ name: "reason", wide: true, label: "Reason", type: "textarea", required: true }],
    submitLabel: "Confirm cancellation",
    onSubmit: (values) => report(context, save(values.reason), success)
  });
}

/* ---------- payment forms ---------- */

// Invoices that can receive this kind of payment, with the highest amount allowed.
function payableInvoices(data, category) {
  const rule = transactionCategories[category];
  return getInvoices(data)
    .filter((invoice) => !invoice.cancelled && invoice.type === rule.invoiceType && (!rule.returnType || invoice.returnType === rule.returnType))
    .map((invoice) => ({ invoice, due: rule.returnType ? refundDue(data, invoice) : invoiceBalance(data, invoice) }))
    .filter((entry) => entry.due > 0);
}

function showPaymentForm(context, category, invoiceId = "") {
  const rule = transactionCategories[category];
  const choices = rule.invoiceType ? payableInvoices(context.data, category) : [];
  if (rule.invoiceType && !choices.length) { context.toast("There is no invoice with an amount due for this payment."); return; }
  const selected = choices.find((entry) => entry.invoice.id === invoiceId) || choices[0];
  const operationKey = createId("payment-attempt");
  const fields = [];
  if (rule.invoiceType) fields.push({ name: "invoiceId", wide: true, label: "Invoice", type: "select", required: true, value: selected.invoice.id, options: choices.map(({ invoice, due }) => ({ value: invoice.id, label: `${invoice.number} · ${invoice.partyName} · due ${formatDemoMoney(due)}` })) });
  if (category === "expense") fields.push({ name: "expenseType", label: "Expense type", type: "select", required: true, value: "other", options: toOptions(expenseTypeLabels) });
  if (!rule.invoiceType) fields.push({ name: "description", label: "Description", required: true });
  fields.push(
    { name: "amount", label: "Amount (EGP)", type: "number", min: "0.01", step: "0.01", required: true, value: selected?.due || "" },
    { name: "date", label: "Date", type: "date", required: true, value: localToday() },
    { name: "method", label: "Payment method", type: "select", required: true, value: "cash", options: methodOptions },
    { name: "reference", label: "Reference (bank / cheque number)" }
  );
  showFormDialog({
    title: rule.label,
    description: rule.direction === "in" ? "Cash In: money received." : "Cash Out: money paid.",
    fields,
    submitLabel: "Record",
    onSubmit: (values) => report(context, recordTransaction({ ...values, category, operationKey }, context.user.id), "Transaction recorded.")
  });
}

/* ---------- invoice pages ---------- */

function invoiceTable(context, title, invoices, subtitle = "") {
  const { data, navigate } = context;
  const rows = invoices.map((invoice) => ({
    ...invoice, status: invoiceStatus(data, invoice), balance: invoiceBalance(data, invoice),
    tenderNumber: data.tenders.find((entry) => entry.id === invoice.tenderId)?.tenderNumber || "—",
    searchText: `${invoice.number} ${invoice.partyName} ${data.tenders.find((entry) => entry.id === invoice.tenderId)?.tenderNumber}`
  }));
  addTable(context.container, title, subtitle, rows, [
    { key: "number", label: "Invoice", render: (row) => twoLines(row.number, invoiceTypeLabels[row.type]) },
    { key: "date", label: "Date", render: (row) => dateLabel(row.date) },
    { key: "category", label: "Category", render: (row) => categoryLabels[row.category] },
    { key: "partyName", label: "Supplier / organization", render: (row) => twoLines(row.partyName, row.tenderNumber) },
    { key: "amount", label: "Amount", render: (row) => formatDemoMoney(row.amount) },
    { key: "balance", label: "Balance due", render: (row) => row.type === "return" ? "—" : formatDemoMoney(row.balance) },
    { key: "status", label: "Status", render: (row) => invoiceBadge(row.status) },
    { key: "actions", label: "", sortable: false, render: (row) => actionGroup([["Open", () => navigate("invoice-details", { id: row.id })]]) }
  ], {
    initialSort: "date", initialDirection: -1, searchPlaceholder: "Search number, name, or tender",
    filters: [{ label: "All statuses", options: Object.keys(invoiceStatusLabels), labelFor: (value) => invoiceStatusLabels[value], match: (row, value) => row.status === value }],
    emptyTitle: "No invoices", emptyText: "Invoices will appear here."
  });
}

function invoiceListPage(context, title, subtitle, filter, newButton) {
  addPageHeader(context.container, title, subtitle, isAccountant(context) && newButton ? [makeButton(newButton[0], () => newButton[1](context), "button button-primary")] : []);
  invoiceTable(context, title, getInvoices(context.data).filter(filter));
}

function facts(pairs) {
  const list = createElement("dl", "delivery-facts");
  for (const [label, value] of pairs) list.append(createElement("dt", "", label), createElement("dd", "", String(value || "—")));
  return list;
}

function renderInvoiceDetails(context) {
  const { container, data, user, navigate } = context;
  const invoice = getInvoice(data, context.params.get("id"));
  if (!invoice) { addPageHeader(container, "Invoice", "Invoice not found."); return; }
  const status = invoiceStatus(data, invoice);
  const actions = [];
  if (isAccountant(context) && !invoice.cancelled) {
    const category = { sales: "customer-payment", purchase: "supplier-payment", return: invoice.returnType === "factory" ? "supplier-refund" : "customer-refund" }[invoice.type];
    const due = invoice.type === "return" ? refundDue(data, invoice) : invoiceBalance(data, invoice);
    if (due > 0) actions.push(makeButton(invoice.type === "return" ? "Record refund" : "Record payment", () => showPaymentForm(context, category, invoice.id), "button button-primary"));
    if (invoice.type === "purchase" && invoice.accountingStatus === "pending") {
      actions.push(makeButton("Mark received", () => showConfirmDialog(`Mark ${invoice.number} as received by accounting?`, () => report(context, markInvoiceReceived(invoice.id, user.id), "Invoice marked received."))));
    }
    const nextPayStatus = status === "paid" ? "unpaid" : "paid";
    actions.push(makeButton(status === "paid" ? "Mark Unpaid" : "Mark Paid", () => report(context, window.ESTS.setInvoicePaymentStatus(invoice.id, nextPayStatus, user.id), `Invoice marked ${nextPayStatus}.`)));
    actions.push(makeButton("Edit", () => showEditForm(context, invoice)));
    actions.push(makeButton("Cancel invoice", () => showReasonForm(context, `Cancel ${invoice.number}`, "The invoice stays visible as cancelled. It cannot be restored.", (reason) => cancelInvoice(invoice.id, reason, user.id), "Invoice cancelled.")));
  }
  addPageHeader(container, invoice.number, `${invoiceTypeLabels[invoice.type]} · ${invoice.partyName}`, actions);

  const summary = makePanel("Invoice");
  const order = data.supplyOrders.find((entry) => entry.id === invoice.supplyOrderId);
  summary.append(invoiceBadge(status), facts([
    ["Invoice date", dateLabel(invoice.date)], ["Category", categoryLabels[invoice.category]],
    ["Related tender", data.tenders.find((entry) => entry.id === invoice.tenderId)?.tenderNumber],
    ["Related order", [order?.supplyOrderNumber, data.deliveryOrders.find((entry) => entry.id === invoice.deliveryOrderId)?.deliveryNumber].filter(Boolean).join(" · ")],
    ["Supplier / organization", invoice.partyName],
    ["Original invoice", getInvoice(data, invoice.originalInvoiceId)?.number],
    ["Amount", formatDemoMoney(invoice.amount)],
    ["Paid / refunded", formatDemoMoney(paidAmount(data, invoice.id))],
    ["Balance due", invoice.type === "return" ? "—" : formatDemoMoney(invoiceBalance(data, invoice))],
    ["Payment method (expected)", paymentMethodLabels[invoice.paymentMethod]],
    ["Attachments (names only)", (invoice.attachmentNames || []).join(", ")],
    ["Notes", invoice.notes],
    ...(invoice.type === "purchase" && invoice.purchaseId ? [["Warehouse receipt", warehouseText(data, invoice)]] : [])
  ]));
  container.append(summary);

  addTable(container, "Items", "", invoice.items, [
    { key: "description", label: "Item" }, { key: "quantity", label: "Quantity" },
    { key: "unitPrice", label: "Unit price", render: (row) => formatDemoMoney(row.unitPrice) },
    { key: "total", label: "Line total", render: (row) => formatDemoMoney(money(row.quantity * row.unitPrice)) }
  ]);
  transactionTable(context, "Payments", data.transactions.filter((entry) => entry.invoiceId === invoice.id));
  historyTable(context, "History", data.invoiceAudit.filter((entry) => entry.reference === invoice.number));
}

/* ---------- transactions ---------- */

function transactionTable(context, title, transactions) {
  const { data, user } = context;
  const rows = transactions.map((entry) => {
    const invoice = entry.invoiceId ? getInvoice(data, entry.invoiceId) : null;
    return { ...entry, invoice, searchText: `${entry.number} ${invoice?.number} ${invoice?.partyName} ${entry.description} ${entry.reference}` };
  });
  addTable(context.container, title, "Cancelled transactions stay listed and are not counted.", rows, [
    { key: "number", label: "Transaction", render: (row) => twoLines(row.number, row.direction === "in" ? "Cash In" : "Cash Out") },
    { key: "date", label: "Date", render: (row) => dateLabel(row.date) },
    { key: "category", label: "Type", render: (row) => twoLines(transactionCategories[row.category].label, row.expenseType ? expenseTypeLabels[row.expenseType] : "") },
    { key: "invoiceId", label: "Invoice / description", render: (row) => row.invoice ? twoLines(row.invoice.number, row.invoice.partyName) : row.description },
    { key: "method", label: "Method", render: (row) => twoLines(paymentMethodLabels[row.method], row.reference) },
    { key: "amount", label: "Amount", render: (row) => formatDemoMoney(row.amount) },
    { key: "status", label: "Status", render: (row) => makeStatusBadge(row.status === "active" ? "completed" : "cancelled", row.status === "active" ? "Recorded" : "Cancelled") },
    { key: "actions", label: "", sortable: false, render: (row) => isAccountant(context) && row.status === "active"
      ? actionGroup([["Cancel", () => showReasonForm(context, `Cancel ${row.number}`, "The record stays visible and stops counting.", (reason) => cancelTransaction(row.id, reason, user.id), "Transaction cancelled.")]]) : "—" }
  ], { initialSort: "date", initialDirection: -1, searchPlaceholder: "Search transaction, invoice, or reference", emptyTitle: "No transactions", emptyText: "Recorded money will appear here." });
}

function cashPage(context, direction) {
  const buttons = Object.entries(transactionCategories)
    .filter(([key, rule]) => rule.direction === direction && key !== "salary")
    .map(([key, rule]) => makeButton(rule.label, () => showPaymentForm(context, key)));
  addPageHeader(context.container, direction === "in" ? "Cash In" : "Cash Out", direction === "in" ? "Money received by the company." : "Money paid by the company. Salaries are recorded from Payroll.", isAccountant(context) ? buttons : []);
  transactionTable(context, direction === "in" ? "Incoming payments" : "Outgoing payments", context.data.transactions.filter((entry) => entry.direction === direction));
}

/* ---------- history and reconciliation ---------- */

function historyTable(context, title, entries) {
  addTable(context.container, title, "Frontend demonstration: browser data can be edited, so this is not a secure audit log.", entries.map((entry) => ({ ...entry, searchText: `${entry.reference} ${entry.action} ${entry.reason}` })), [
    { key: "at", label: "Date and time", render: (row) => new Date(row.at).toLocaleString("en-GB") },
    { key: "reference", label: "Reference" }, { key: "action", label: "Action" },
    { key: "previousValue", label: "Previous value", render: (row) => row.previousValue || "—" },
    { key: "newValue", label: "New value", render: (row) => row.newValue || "—" },
    { key: "userId", label: "User", render: (row) => userName(row.userId) },
    { key: "reason", label: "Reason", render: (row) => row.reason || "—" }
  ], { initialSort: "at", initialDirection: -1, searchPlaceholder: "Search reference, action, or reason", emptyTitle: "No history yet", emptyText: "Changes and cancellations appear here." });
}

function showReconciliationForm(context, month) {
  showFormDialog({
    title: "Reconcile a payment method",
    description: `Enter the net movement for ${month} from the counted cash box or bank statement (money in minus money out).`,
    fields: [
      { name: "method", label: "Payment method", type: "select", required: true, value: "cash", options: methodOptions },
      { name: "actualNet", label: "Actual net (EGP)", type: "number", step: "0.01", required: true },
      { name: "notes", wide: true, label: "Notes", type: "textarea" }
    ],
    submitLabel: "Save comparison",
    onSubmit(values) {
      const recorded = recordedNet(context.data, month, values.method);
      return report(context, saveReconciliation({ ...values, month }, recorded, context.user.id), "Comparison saved. No records were changed.");
    }
  });
}

function recordedNet(data, month, method) {
  return money(activeTransactions(data).filter((entry) => entry.method === method && inMonth(entry.date, month))
    .reduce((total, entry) => total + (entry.direction === "in" ? entry.amount : -entry.amount), 0));
}

// Things the accountant should look at. Nothing is changed automatically.
function findOpenIssues(data) {
  const issues = [];
  for (const delivery of data.deliveryOrders) {
    const quantity = uninvoicedQuantity(data, delivery);
    if (quantity > 0) issues.push({ reference: delivery.deliveryNumber, issue: `${quantity} delivered unit(s) have no sales invoice.` });
  }
  for (const choice of creditableReturns(data)) issues.push({ reference: choice.number, issue: `Needs a return invoice for ${choice.quantity} unit(s).` });
  for (const invoice of getInvoices(data)) {
    if (invoiceBalance(data, invoice) < 0) issues.push({ reference: invoice.number, issue: `Refund due: ${formatDemoMoney(-invoiceBalance(data, invoice))}.` });
    if (invoice.type === "purchase" && !invoice.cancelled && invoice.purchaseId && invoice.receivedQuantity === undefined) {
      issues.push({ reference: invoice.number, issue: "Goods are not yet received by the warehouse." });
    }
  }
  return issues;
}

function renderReconciliation(context) {
  const { data } = context;
  const month = selectedMonth(context);
  const picker = createElement("input", "text-input");
  picker.type = "month";
  picker.value = month;
  picker.setAttribute("aria-label", "Month");
  picker.addEventListener("change", () => context.navigate("reconciliation", { month: picker.value }));
  addPageHeader(context.container, "Financial reconciliation", "Compare recorded money with real balances and check for missing invoices.",
    [picker, makeButton("Reconcile", () => showReconciliationForm(context, month), "button button-primary")]);
  addTable(context.container, `Recorded net by method · ${month}`, "", Object.entries(paymentMethodLabels).map(([method, label]) => ({ label, net: recordedNet(data, month, method) })), [
    { key: "label", label: "Method" }, { key: "net", label: "Recorded net", render: (row) => formatDemoMoney(row.net) }
  ]);
  addTable(context.container, "Saved comparisons", "", data.reconciliations, [
    { key: "date", label: "Date", render: (row) => dateLabel(row.date) }, { key: "month", label: "Month" },
    { key: "method", label: "Method", render: (row) => paymentMethodLabels[row.method] },
    { key: "recordedNet", label: "Recorded", render: (row) => formatDemoMoney(row.recordedNet) },
    { key: "actualNet", label: "Actual", render: (row) => formatDemoMoney(row.actualNet) },
    { key: "difference", label: "Difference", render: (row) => formatDemoMoney(row.difference) },
    { key: "notes", label: "Notes" }
  ]);
  addTable(context.container, "Open checks", "", findOpenIssues(data), [{ key: "reference", label: "Reference" }, { key: "issue", label: "What to check" }],
    { emptyTitle: "Nothing to check", emptyText: "All deliveries and returns are covered." });
}

function renderDashboard(context) {
  const { data, navigate } = context;
  const summary = monthlySummary(data, localToday().slice(0, 7));
  addPageHeader(context.container, "Accounting dashboard", "Figures for the current month, calculated from recorded invoices and payments.",
    [makeButton("Record Invoices in Excel", () => exportInvoicesExcel(data), "button button-primary"), makeButton("Print Monthly Financial Reports", () => navigate("report-financial")), makeButton("Sales invoices", () => navigate("sales-invoices"))]);
  statCards(context.container, [
    ["Revenue this month", summary.revenue], ["Cash In", summary.cashIn], ["Cash Out", summary.cashOut],
    ["Owed to the company", outstanding(data, "sales")], ["Company owes", outstanding(data, "purchase")], ["Operating expenses", summary.expenses]
  ]);
  invoiceTable(context, "Invoices with an amount due", getInvoices(data).filter((invoice) => invoiceBalance(data, invoice) > 0));
}


function exportInvoicesExcel(data) {
  const rows = getInvoices(data).map((inv) => [
    inv.number, invoiceTypeLabels[inv.type], dateLabel(inv.date), inv.partyName, inv.amount, invoiceStatusLabels[invoiceStatus(data, inv)] || "Unpaid"
  ]);
  const lines = [["Invoice", "Type", "Date", "Party", "Amount (EGP)", "Payment Status"], ...rows];
  const csv = lines.map((line) => line.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const link = createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  link.download = `invoices-${localToday()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function renderWarehouseSummary(context) {
  const { container } = context;
  const invData = window.ESTS.getInventoryData();
  addPageHeader(container, "Warehouse Summary", "Read-only Goods In and Goods Out summary for checking recorded invoices.");

  const buildReadOnlyTable = (title, movements) => {
    const panel = makePanel(title);
    if (!movements.length) {
      panel.append(createElement("p", "panel-subtitle", "No records."));
      return panel;
    }
    const wrap = createElement("div", "table-wrap");
    const table = createElement("table", "data-table");
    const thead = createElement("thead");
    const headRow = createElement("tr");
    for (const label of ["Item name", "Quantity", "Date", "Price"]) headRow.append(createElement("th", "", label));
    thead.append(headRow);
    const tbody = createElement("tbody");
    for (const m of movements) {
      const item = invData.inventoryItems.find((i) => i.id === m.itemId);
      const tr = createElement("tr");
      tr.append(
        createElement("td", "", m.itemName || item?.name || "—"),
        createElement("td", "", String(m.quantity)),
        createElement("td", "", dateLabel(m.movementDate)),
        createElement("td", "", formatDemoMoney(m.price || item?.unitPrice || 0))
      );
      tbody.append(tr);
    }
    table.append(thead, tbody);
    wrap.append(table);
    panel.append(wrap);
    return panel;
  };

  const goodsIn = (invData.stockMovements || []).filter((m) => m.direction === "in");
  const goodsOut = (invData.stockMovements || []).filter((m) => m.direction === "out");
  container.append(buildReadOnlyTable("Goods In", goodsIn));
  container.append(buildReadOnlyTable("Goods Out", goodsOut));
}

const accountingPageIds = new Set(["warehouse-summary", "accounting", "sales-invoices", "purchase-invoices", "return-invoices", "stock-invoices", "cash-in", "cash-out", "financial-transactions", "payment-records", "invoice-history", "cancelled-invoices", "reconciliation", "invoice-details"]);

function renderAccountingPage(baseContext) {
  const context = { ...baseContext, data: getAccountingData(), refresh: () => renderAccountingPage(baseContext) };
  const { container, pageId, data } = context;
  container.replaceChildren();

  if (pageId === "accounting") renderDashboard(context);
  else if (pageId === "sales-invoices") invoiceListPage(context, "Sales invoices", "Invoices to public-sector organizations, created from confirmed deliveries.", (i) => i.type === "sales", ["New sales invoice", showSalesForm]);
  else if (pageId === "purchase-invoices") invoiceListPage(context, "Purchase invoices", "Invoices from factories and suppliers.", (i) => i.type === "purchase", ["New purchase invoice", showPurchaseForm]);
  else if (pageId === "return-invoices") invoiceListPage(context, "Return invoices", "Credits for units returned by organizations or sent back to factories.", (i) => i.type === "return", ["New return invoice", showReturnForm]);
  else if (pageId === "stock-invoices") invoiceListPage(context, "Stock invoices", "Purchase invoices classified as company stock. Change the category from the invoice.", (i) => i.category === "company-stock", ["New purchase invoice", showPurchaseForm]);
  else if (pageId === "cancelled-invoices") invoiceListPage(context, "Cancelled invoices", "Cancelled invoices are kept and never counted.", (i) => i.cancelled);
  else if (pageId === "cash-in") cashPage(context, "in");
  else if (pageId === "cash-out") cashPage(context, "out");
  else if (pageId === "financial-transactions") { addPageHeader(container, "Financial transactions", "All money in and out."); transactionTable(context, "Transactions", data.transactions); }
  else if (pageId === "payment-records") { addPageHeader(container, "Payment records", "Payments and refunds linked to invoices."); transactionTable(context, "Invoice payments", data.transactions.filter((entry) => entry.invoiceId)); }
  else if (pageId === "invoice-history") { addPageHeader(container, "Invoice history", "Creations, changes, payments, and cancellations."); historyTable(context, "Audit history", data.invoiceAudit); }
  else if (pageId === "reconciliation") renderReconciliation(context);
  else if (pageId === "invoice-details") renderInvoiceDetails(context);
  else if (pageId === "warehouse-summary") renderWarehouseSummary(context);
}

Object.assign(window.ESTS, { showPaymentForm, accountingPageIds, renderAccountingPage });
})();
