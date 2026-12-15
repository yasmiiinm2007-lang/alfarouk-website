// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};
const { budgetLineLabels, expenseTypeLabels, samplePayrollEmployees, transactionCategories } = window.ERP;
const { addSalary, getAccountingData, paySalary, saveBudget, saveFinanceSettings } = window.ERP;
const { activeTransactions, budgetActual, getInvoices, inMonth, invoiceBalance, money, monthlySummary, outstanding } = window.ERP;
const { localToday } = window.ERP;
const { createElement, showConfirmDialog, showFormDialog } = window.ERP;
const { actionGroup, addTable, methodOptions, monthHeader, report, selectedMonth, statCards, toOptions, twoLines } = window.ERP;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel, makeStatusBadge } = window.ERP;

const moneyColumn = (key, label) => ({ key, label, render: (row) => formatDemoMoney(row[key]) });
const isAccountant = (context) => context.user.roleId === "accountant";

function renderSummary(context, title = "Monthly financial summary") {
  const month = selectedMonth(context);
  const summary = monthlySummary(context.data, month);
  monthHeader(context, title, "Calculated from recorded invoices and payments. Demo data.");
  statCards(context.container, [
    ["Revenue", summary.revenue, "Sales invoices minus customer returns"],
    ["Operating expenses", summary.expenses, "Paid expenses and salaries"],
    ["Cash received", summary.cashIn], ["Cash paid", summary.cashOut], ["Net cash", summary.netCash],
    ["Owed to the company", summary.receivable, "All months, as of today"],
    ["Company owes", summary.payable, "All months, as of today"],
    ["Gross profit", summary.profit.available ? summary.profit.grossProfit : "Not available"],
    ["Net profit", summary.profit.available ? summary.profit.netProfit : "Not available"]
  ]);
}

function renderRevenue(context) {
  const month = selectedMonth(context);
  monthHeader(context, "Revenue", "Revenue counts on the invoice date, even if payment arrives later. Customer return invoices reduce it.");
  const rows = getInvoices(context.data)
    .filter((invoice) => !invoice.cancelled && inMonth(invoice.date, month) && (invoice.type === "sales" || invoice.type === "return" && invoice.returnType === "customer"))
    .map((invoice) => ({ ...invoice, value: invoice.type === "sales" ? invoice.amount : -invoice.amount }));
  statCards(context.container, [["Revenue", monthlySummary(context.data, month).revenue]]);
  addTable(context.container, "Revenue lines", "", rows, [
    { key: "number", label: "Invoice" }, { key: "date", label: "Date", render: (row) => dateLabel(row.date) },
    { key: "partyName", label: "Organization" }, moneyColumn("value", "Revenue")
  ], { emptyTitle: "No revenue this month" });
}

function renderExpenses(context) {
  const month = selectedMonth(context);
  monthHeader(context, "Expenses", "Company expenses and salaries actually paid. Factory payments for stock are not counted here.");
  statCards(context.container, [["Operating expenses", monthlySummary(context.data, month).expenses]]);
  const rows = activeTransactions(context.data).filter((entry) => ["expense", "salary"].includes(entry.category) && inMonth(entry.date, month));
  addTable(context.container, "Expense lines", "", rows, [
    { key: "number", label: "Transaction" }, { key: "date", label: "Date", render: (row) => dateLabel(row.date) },
    { key: "category", label: "Type", render: (row) => expenseTypeLabels[row.expenseType] || transactionCategories[row.category].label },
    { key: "description", label: "Description" }, moneyColumn("amount", "Amount")
  ], { emptyTitle: "No expenses this month" });
}

function renderProfitLoss(context) {
  const { data, user } = context;
  const month = selectedMonth(context);
  const summary = monthlySummary(data, month);
  monthHeader(context, "Profit & Loss", "Profit is shown only when a cost definition is configured and every cost is known.");
  const panel = makePanel("Statement", `Month ${month}`);
  const profit = summary.profit;
  const lines = [["Revenue", formatDemoMoney(summary.revenue)]];
  if (profit.available) {
    lines.push(["Cost of sales", formatDemoMoney(profit.costOfSales)], ["Gross profit", formatDemoMoney(profit.grossProfit)],
      ["Operating expenses", formatDemoMoney(summary.expenses)], ["Net profit (before any tax)", formatDemoMoney(profit.netProfit)]);
  } else {
    lines.push(["Operating expenses", formatDemoMoney(summary.expenses)], ["Gross and net profit", `Not available. ${profit.reason}`]);
  }
  const list = createElement("dl", "delivery-facts");
  for (const [label, value] of lines) list.append(createElement("dt", "", label), createElement("dd", "", value));
  panel.append(list);
  if (isAccountant(context)) {
    const enabled = data.financeSettings.useAverageCost;
    const question = enabled ? "Turn off the profit calculation?" : "Use the average purchase price as the cost of each sold unit? Confirm this definition with the company first.";
    const actions = createElement("div", "workflow-link-grid");
    actions.append(makeButton(enabled ? "Turn off profit calculation" : "Configure: average purchase cost", () => showConfirmDialog(question, () => report(context, saveFinanceSettings(!enabled, user.id), "Cost definition saved."))));
    panel.append(actions);
  }
  context.container.append(panel);
}

function renderOutstanding(context) {
  const { data, navigate } = context;
  addPageHeader(context.container, "Outstanding payments", "No due dates are shown because payment terms are not confirmed.");
  statCards(context.container, [["Owed to the company", outstanding(data, "sales")], ["Company owes", outstanding(data, "purchase")]]);
  for (const [type, title] of [["sales", "Receivable from organizations"], ["purchase", "Payable to factories and suppliers"]]) {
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
  monthHeader(context, "Company budget", "Planned amounts compared with money actually paid in the month.");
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
    title: `Add salary · ${month}`,
    description: "Type the amount to distribute. The system does not calculate salaries, deductions, or tax.",
    fields: [
      { name: "employeeId", label: "Employee (sample)", type: "select", required: true, value: samplePayrollEmployees[0].id, options: samplePayrollEmployees.map((entry) => ({ value: entry.id, label: entry.name })) },
      { name: "amount", label: "Amount (EGP)", type: "number", min: "0.01", step: "0.01", required: true }
    ],
    submitLabel: "Add to payroll",
    onSubmit: (values) => report(context, addSalary({ ...values, month }, context.user.id), "Salary line added.")
  });
}

function showPaySalaryForm(context, salary) {
  showFormDialog({
    title: `Pay salary · ${formatDemoMoney(salary.amount)}`,
    description: "Records a Cash Out transaction.",
    fields: [
      { name: "date", label: "Payment date", type: "date", required: true, value: localToday() },
      { name: "method", label: "Method", type: "select", required: true, value: "cash", options: methodOptions },
      { name: "reference", label: "Reference (bank / cheque number)" }
    ],
    submitLabel: "Record payment",
    onSubmit: (values) => report(context, paySalary(salary.id, values, context.user.id), "Salary payment recorded.")
  });
}

function renderPayroll(context) {
  const month = selectedMonth(context);
  monthHeader(context, "Payroll", "Basic salary distribution with sample names.");
  if (isAccountant(context)) context.container.append(makeButton("Add salary", () => showSalaryForm(context, month), "button button-primary finance-action"));
  const rows = context.data.payroll.filter((entry) => entry.month === month)
    .map((entry) => ({ ...entry, name: samplePayrollEmployees.find((person) => person.id === entry.employeeId)?.name }));
  addTable(context.container, "Salary lines", "", rows, [
    { key: "name", label: "Employee", render: (row) => twoLines(row.name, row.employeeId) },
    moneyColumn("amount", "Amount"),
    { key: "transactionId", label: "Status", render: (row) => makeStatusBadge(row.transactionId ? "completed" : "pending", row.transactionId ? "Paid" : "Planned") },
    { key: "actions", label: "", sortable: false, render: (row) => isAccountant(context) && !row.transactionId ? actionGroup([["Pay", () => showPaySalaryForm(context, row)]]) : "—" }
  ], { emptyTitle: "No salaries for this month" });
}

const financePageIds = new Set(["monthly-summary", "revenue", "expenses", "profit-loss", "outstanding-payments", "company-budget", "budget-overview", "payroll"]);

function renderFinancePage(baseContext) {
  const context = { ...baseContext, data: getAccountingData(), refresh: () => renderFinancePage(baseContext) };
  const { pageId } = context;
  context.container.replaceChildren();

  if (pageId === "monthly-summary") renderSummary(context);
  else if (pageId === "dashboard") renderSummary(context, "Company overview");
  else if (pageId === "revenue") renderRevenue(context);
  else if (pageId === "expenses") renderExpenses(context);
  else if (pageId === "profit-loss") renderProfitLoss(context);
  else if (pageId === "outstanding-payments") renderOutstanding(context);
  else if (pageId === "company-budget" || pageId === "budget-overview") renderBudget(context);
  else if (pageId === "payroll") renderPayroll(context);
}

Object.assign(window.ERP, { financePageIds, renderFinancePage });
})();
