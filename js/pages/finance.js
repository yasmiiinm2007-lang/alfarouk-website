// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { budgetLineLabels, expenseTypeLabels, samplePayrollEmployees, transactionCategories } = window.ESTS;
const { addSalary, distributeSalary, getAccountingData, paySalary, receiveMonthlyProfit, saveBudget, saveFinanceSettings } = window.ESTS;
const { getWorkflowData, grantPowerOfAttorney, recordSignedDocument } = window.ESTS;
const { activeTransactions, budgetActual, getInvoices, inMonth, invoiceBalance, money, monthlySummary, outstanding } = window.ESTS;
const { localToday } = window.ESTS;
const { createElement, showConfirmDialog, showFormDialog } = window.ESTS;
const { actionGroup, addTable, methodOptions, monthHeader, report, selectedMonth, statCards, toOptions, twoLines } = window.ESTS;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel, makeStatusBadge } = window.ESTS;

const moneyColumn = (key, label) => ({ key, label, render: (row) => formatDemoMoney(row[key]) });
const isAccountant = (context) => context.user.roleId === "accountant";
const isOwner = (context) => context.user.roleId === "owner";
const isManager = (context) => context.user.roleId === "manager";

function renderOwnerDashboard(context) {
  const month = selectedMonth(context);
  const summary = monthlySummary(context.data, month);
  const netProfit = summary.profit.available ? summary.profit.netProfit : 0;
  const profitRecord = (context.data.monthlyProfits || []).find((entry) => entry.month === month);
  const workflowData = getWorkflowData();

  addPageHeader(context.container, "Company Owner Overview", "Review Monthly Reports, receive monthly profits, grant Power of Attorney, and sign documents and checks.", [
    makeButton("Monthly Report", () => context.navigate("report-monthly"), "button button-primary"),
    makeButton("Receive Monthly Profits", () => context.navigate("monthly-profits"))
  ]);

  statCards(context.container, [
    ["Monthly profit (" + month + ")", summary.profit.available ? netProfit : "Not available", summary.profit.available ? "Calculated from recorded operations" : summary.profit.reason],
    ["Profit receipt status", profitRecord?.received ? `Received (${dateLabel(profitRecord.receivedDate)})` : "Pending receipt"],
    ["Powers of Attorney", (workflowData.powersOfAttorney || []).length, "Recorded authorizations"],
    ["Signed documents & checks", (workflowData.signedDocuments || []).length, "Recorded signatures"]
  ]);

  const panel = makePanel("Company Owner Actions", "Access your authorized workflows.");
  const grid = createElement("div", "workflow-link-grid");
  grid.append(
    makeButton("Review Monthly Reports", () => context.navigate("report-monthly"), "button button-primary"),
    makeButton("Receive Monthly Profits", () => context.navigate("monthly-profits")),
    makeButton("Grant Power of Attorney", () => context.navigate("power-of-attorney")),
    makeButton("Sign Documents and Checks", () => context.navigate("sign-documents"))
  );
  panel.append(grid);
  context.container.append(panel);
}

function showReceiveProfitForm(context, month, amount) {
  showFormDialog({
    title: `Receive Monthly Profit · ${month}`,
    description: "Mark the monthly profit as received and record the date of receipt.",
    fields: [
      { name: "amount", label: "Monthly profit (EGP)", type: "number", step: "0.01", required: true, value: amount },
      { name: "date", label: "Date of receipt", type: "date", required: true, value: localToday() }
    ],
    submitLabel: "Mark profit as received",
    onSubmit: (values) => report(context, receiveMonthlyProfit(month, values.amount, values.date, context.user.id), "Monthly profit marked as received.")
  });
}

function renderMonthlyProfits(context) {
  const month = selectedMonth(context);
  const summary = monthlySummary(context.data, month);
  const calculatedProfit = summary.profit.available ? summary.profit.netProfit : 0;
  const existing = (context.data.monthlyProfits || []).find((entry) => entry.month === month);

  monthHeader(context, "Receive Monthly Profits", "View the monthly profit, mark it as received, and record the date of receipt.");
  statCards(context.container, [
    ["Monthly profit (" + month + ")", summary.profit.available ? calculatedProfit : "Not available"],
    ["Status", existing?.received ? "Received" : "Pending"],
    ["Date of receipt", existing?.receivedDate ? dateLabel(existing.receivedDate) : "—"]
  ]);

  if (isOwner(context)) {
    context.container.append(makeButton(
      existing?.received ? "Update receipt date" : "Mark profit as received",
      () => showReceiveProfitForm(context, month, existing?.amount ?? calculatedProfit),
      "button button-primary finance-action"
    ));
  }

  addTable(context.container, "Monthly profit receipts", "", context.data.monthlyProfits || [], [
    { key: "month", label: "Month" },
    moneyColumn("amount", "Monthly profit"),
    { key: "received", label: "Status", render: (row) => makeStatusBadge(row.received ? "completed" : "pending", row.received ? "Received" : "Pending") },
    { key: "receivedDate", label: "Date of receipt", render: (row) => dateLabel(row.receivedDate) }
  ], { emptyTitle: "No profit receipts recorded", emptyText: "Mark a monthly profit as received to record the date of receipt." });
}

function showPowerOfAttorneyForm(context) {
  showFormDialog({
    title: "Grant Power of Attorney",
    description: "Record Power of Attorney status and date.",
    fields: [
      { name: "date", label: "Date", type: "date", required: true, value: localToday() },
      { name: "status", label: "Status", type: "select", required: true, value: "Granted", options: [{ value: "Granted", label: "Granted" }, { value: "Revoked", label: "Revoked" }] }
    ],
    submitLabel: "Save",
    onSubmit(values) {
      const result = grantPowerOfAttorney(values, context.user.id);
      if (!result.ok) { context.toast("Could not save Power of Attorney."); return false; }
      context.toast("Power of Attorney saved.");
      context.refresh();
      return true;
    }
  });
}

function renderPowerOfAttorney(context) {
  const workflowData = getWorkflowData();
  addPageHeader(context.container, "Grant Power of Attorney", "Authorize the General Manager to sign documents and checks on behalf of the company.", [
    makeButton("Grant Power of Attorney", () => showPowerOfAttorneyForm(context), "button button-primary")
  ]);
  addTable(context.container, "Power of Attorney records", "", workflowData.powersOfAttorney || [], [
    { key: "date", label: "Date", render: (row) => dateLabel(row.date) },
    { key: "status", label: "Status", render: (row) => makeStatusBadge(row.status === "Granted" ? "completed" : "cancelled", row.status) }
  ], { emptyTitle: "No Power of Attorney records", emptyText: "Record a Power of Attorney above." });
}

function showSignDocumentForm(context) {
  showFormDialog({
    title: "Sign Documents and Checks",
    description: "Record a signed document or check.",
    fields: [
      { name: "documentName", label: "Document name", required: true, placeholder: "Example: Check #1042 or Tender Authorization" },
      { name: "date", label: "Date", type: "date", required: true, value: localToday() }
    ],
    submitLabel: "Record signature",
    onSubmit(values) {
      const result = recordSignedDocument(values, context.user.id, context.user.roleId);
      if (!result.ok) { context.toast("Could not save signed document."); return false; }
      context.toast("Signed document recorded.");
      context.refresh();
      return true;
    }
  });
}

function renderSignDocuments(context) {
  const workflowData = getWorkflowData();
  addPageHeader(context.container, "Sign Documents and Checks", "Record signed company documents and checks.", [
    makeButton("Sign document or check", () => showSignDocumentForm(context), "button button-primary")
  ]);
  addTable(context.container, "Signed documents and checks", "", workflowData.signedDocuments || [], [
    { key: "documentName", label: "Document name" },
    { key: "date", label: "Date", render: (row) => dateLabel(row.date) },
    { key: "roleId", label: "Signed by", render: (row) => row.roleId === "owner" ? "Company Owner" : "General Manager" }
  ], { emptyTitle: "No signed documents", emptyText: "Record a signed document or check above." });
}

function renderOutstanding(context) {
  const { data, navigate } = context;
  addPageHeader(context.container, "Outstanding payments", "Amounts still due on recorded invoices.");
  statCards(context.container, [["Owed to the company", outstanding(data, "sales")], ["Company owes", outstanding(data, "purchase")]]);
  for (const [type, title] of [["sales", "Receivable from Public Sector Company"], ["purchase", "Payable to Manufacturers"]]) {
    const rows = getInvoices(data).filter((invoice) => invoice.type === type && invoiceBalance(data, invoice) > 0)
      .map((invoice) => ({ ...invoice, balance: invoiceBalance(data, invoice), age: Math.round((new Date(localToday()) - new Date(invoice.date)) / 86400000) }));
    addTable(context.container, title, "", rows, [
      { key: "number", label: "Invoice" }, { key: "partyName", label: "Name" }, { key: "date", label: "Date", render: (row) => dateLabel(row.date) },
      { key: "age", label: "Days old" }, moneyColumn("amount", "Amount"), moneyColumn("balance", "Still due"),
      { key: "actions", label: "", sortable: false, render: (row) => actionGroup([["Open", () => navigate("invoice-details", { id: row.id })]]) }
    ], { emptyTitle: "Nothing outstanding" });
  }
}

function showBudgetForm(context, month) {
  showFormDialog({
    title: `Set budget · ${month}`,
    fields: [
      { name: "line", label: "Budget line", type: "select", required: true, value: "supplier-payment", options: toOptions(budgetLineLabels) },
      { name: "amount", label: "Planned amount (EGP)", type: "number", min: "0", step: "0.01", required: true }
    ],
    submitLabel: "Save budget",
    onSubmit: (values) => report(context, saveBudget(month, values.line, values.amount, context.user.id), "Budget saved.")
  });
}

function renderBudget(context) {
  const { data } = context;
  const month = selectedMonth(context);
  monthHeader(context, "Check Company Budget", "Planned amounts compared with money actually paid in the month to choose payment method (Cash, Check, or Advance payment).");
  const rows = Object.entries(budgetLineLabels).map(([line, label]) => {
    const planned = data.budgets.find((entry) => entry.month === month && entry.line === line)?.amount || 0;
    const actual = budgetActual(data, month, line);
    return { label, planned, actual, remaining: money(planned - actual) };
  });
  if (isAccountant(context)) context.container.append(makeButton("Set budget line", () => showBudgetForm(context, month), "button button-primary finance-action"));
  addTable(context.container, "Budget lines", "A negative remaining value means the plan was exceeded.", rows,
    [{ key: "label", label: "Line" }, moneyColumn("planned", "Planned"), moneyColumn("actual", "Paid"), moneyColumn("remaining", "Remaining")], { pageSize: 10 });
}

function showSalaryForm(context, month) {
  showFormDialog({
    title: `Prepare payroll · ${month}`,
    description: "Enter month, employee name, and amount.",
    fields: [
      { name: "employeeId", label: "Employee name (sample)", type: "select", required: true, value: samplePayrollEmployees[0].id, options: samplePayrollEmployees.map((entry) => ({ value: entry.id, label: entry.name })) },
      { name: "amount", label: "Amount (EGP)", type: "number", min: "0.01", step: "0.01", required: true }
    ],
    submitLabel: "Add to payroll",
    onSubmit: (values) => report(context, addSalary({ ...values, month }, context.user.id), "Salary line added.")
  });
}

function showDistributeSalaryForm(context, salary) {
  showFormDialog({
    title: "Distribute salary",
    description: `Record salary distribution for ${salary.name}.`,
    fields: [
      { name: "distributed", label: "Distributed", type: "select", required: true, value: salary.distributed ? "yes" : "yes", options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] },
      { name: "date", label: "Distribution date", type: "date", required: true, value: salary.distributedDate || localToday() }
    ],
    submitLabel: "Save distribution",
    onSubmit: (values) => report(context, distributeSalary(salary.id, values.distributed, values.date, context.user.id), "Salary distribution updated.")
  });
}

function showPaySalaryForm(context, salary) {
  showFormDialog({
    title: `Pay salary · ${formatDemoMoney(salary.amount)}`,
    description: "Records a Cash Out transaction.",
    fields: [
      { name: "date", label: "Payment date", type: "date", required: true, value: localToday() },
      { name: "method", label: "Method", type: "select", required: true, value: "cash", options: methodOptions },
      { name: "reference", label: "Reference (bank / check number)" }
    ],
    submitLabel: "Record payment",
    onSubmit: (values) => report(context, paySalary(salary.id, values, context.user.id), "Salary payment recorded.")
  });
}

function renderPayroll(context) {
  const month = selectedMonth(context);
  monthHeader(context, isManager(context) ? "Distribute Salaries" : "Prepare Payroll",
    isManager(context) ? "Distribute salaries prepared by the Accountant." : "Prepare payroll (month, employee name, amount).");
  if (isAccountant(context)) context.container.append(makeButton("Prepare payroll", () => showSalaryForm(context, month), "button button-primary finance-action"));
  const rows = context.data.payroll.filter((entry) => entry.month === month)
    .map((entry) => ({ ...entry, name: samplePayrollEmployees.find((person) => person.id === entry.employeeId)?.name || entry.employeeId }));
  addTable(context.container, "Salary lines", "", rows, [
    { key: "month", label: "Month" },
    { key: "name", label: "Employee name" },
    moneyColumn("amount", "Amount"),
    { key: "distributed", label: "Distributed", render: (row) => makeStatusBadge(row.distributed ? "completed" : "pending", row.distributed ? `Yes (${dateLabel(row.distributedDate)})` : "No") },
    { key: "actions", label: "", sortable: false, render: (row) => {
      if (isAccountant(context) && !row.transactionId) return actionGroup([["Pay", () => showPaySalaryForm(context, row)]]);
      if (isManager(context)) return actionGroup([["Distribute", () => showDistributeSalaryForm(context, row)]]);
      return "—";
    } }
  ], { emptyTitle: "No salaries for this month" });
}

const financePageIds = new Set(["monthly-profits", "power-of-attorney", "sign-documents", "outstanding-payments", "budget-overview", "payroll"]);

function renderFinancePage(baseContext) {
  const context = { ...baseContext, data: getAccountingData(), refresh: () => renderFinancePage(baseContext) };
  const { pageId } = context;
  context.container.replaceChildren();

  if (pageId === "dashboard" && isOwner(context)) renderOwnerDashboard(context);
  else if (pageId === "monthly-profits") renderMonthlyProfits(context);
  else if (pageId === "power-of-attorney") renderPowerOfAttorney(context);
  else if (pageId === "sign-documents") renderSignDocuments(context);
  else if (pageId === "outstanding-payments") renderOutstanding(context);
  else if (pageId === "budget-overview") renderBudget(context);
  else if (pageId === "payroll") renderPayroll(context);
}

Object.assign(window.ESTS, { financePageIds, renderFinancePage });
})();
