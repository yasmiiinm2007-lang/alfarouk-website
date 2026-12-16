// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { budgetLineLabels, categoryLabels, invoiceStatusLabels, invoiceTypeLabels, paymentMethodLabels, transactionCategories } = window.ESTS;
const { deliveryStatusLabels, penaltyStatusLabels } = window.ESTS;
const { getRepresentativeName, isOverdue, openStatuses } = window.ESTS;
const { activeTransactions, budgetActual, cashTotal, getInvoices, inMonth, invoiceBalance, invoiceStatus, money, operatingExpenses, outstanding, profit, revenue } = window.ESTS;
const { getDeliveredQuantity, getNetDelivered } = window.ESTS;
const { localToday } = window.ESTS;

// Builds each report from the saved records. Nothing here changes data, and no figure is typed in.
// A report is: { cards, charts, tables, notes }. The page draws it, prints it, and exports it.

/* ---------- helpers ---------- */

function productName(record) {
  return record ? `${record.name} · ${record.modelSpec}` : "—";
}

function sum(list, getValue) {
  return money(list.reduce((total, entry) => total + Number(getValue(entry) || 0), 0));
}

// Keeps a record only if it passes the date, tender, and product filters that are set.
function matches(filters, date, tenderId, product) {
  return inMonth(date, filters.period)
    && (!filters.tender || tenderId === filters.tender)
    && (!filters.product || product === filters.product);
}

function monthsBetween({ from, to }) {
  const months = [];
  let [year, month] = from.slice(0, 7).split("-").map(Number);
  while (months.length < 120) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (key > to.slice(0, 7)) break;
    months.push(key);
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  return months;
}

// The part of one month that is inside the chosen period.
function monthInside(month, period) {
  return { from: period.from > `${month}-01` ? period.from : `${month}-01`, to: period.to < `${month}-31` ? period.to : `${month}-31` };
}

function countBy(list, key, labels) {
  const rows = [];
  for (const [value, label] of Object.entries(labels)) {
    const count = list.filter((entry) => entry[key] === value).length;
    if (count) rows.push({ label, count });
  }
  return rows;
}

function percent(part, whole) {
  return whole ? `${Math.round((part / whole) * 100)}%` : null;
}

const column = (key, label, format = "text") => ({ key, label, format });
const table = (title, columns, rows) => ({ title, columns, rows });
const chart = (title, type, labels, series) => ({ title, type, labels, series });
const countTable = (title, rows) => table(title, [column("label", "Status"), column("count", "Count", "number")], rows);
const tenderNumber = (data, id) => data.tenders.find((entry) => entry.id === id)?.tenderNumber || "—";
const itemOf = (data, id) => data.inventoryItems.find((entry) => entry.id === id);
const componentOf = (data, id) => data.components.find((entry) => entry.id === id);

const tenderStatusLabels = { new: "New", "under-review": "Under review", pricing: "Pricing", submitted: "Submitted", awarded: "Awarded", rejected: "Rejected" };
const requestStatusLabels = { assigned: "Assigned", pricing: "Pricing", "price-selected": "Price selected", purchased: "Purchased", "handed-over": "Handed to warehouse" };

/* ---------- operations ---------- */

// Proposed definition: one operation = one supply order. It is complete when every component is delivered.
function getOperations(data) {
  return data.supplyOrders.map((order) => {
    const components = data.components.filter((entry) => entry.tenderId === order.tenderId);
    const completed = components.length > 0 && components.every((part) => getNetDelivered(data, part.id, order.tenderId) >= part.requiredQuantity);
    const dates = data.deliveryOrders.filter((entry) => entry.tenderId === order.tenderId && getDeliveredQuantity(entry) > 0)
      .map((entry) => entry.actualDate || entry.deliveryDate).sort();
    const endDate = completed ? dates[dates.length - 1] : "";
    const days = Math.max(0, Math.round((new Date(endDate || localToday()) - new Date(order.receivedDate)) / 86400000));
    return {
      number: order.supplyOrderNumber, tenderId: order.tenderId, tender: tenderNumber(data, order.tenderId),
      startDate: order.receivedDate, endDate, days, state: completed ? "Completed" : "In progress"
    };
  });
}

const operationColumns = [column("number", "Supply order"), column("tender", "Tender"), column("startDate", "Received", "date"),
  column("endDate", "Completed on", "date"), column("days", "Days (so far if open)", "number"), column("state", "State")];

/* ---------- shared money parts ---------- */

function cashFlowRows(data, filters) {
  return monthsBetween(filters.period).map((month) => {
    const period = monthInside(month, filters.period);
    const cashIn = cashTotal(data, "in", period);
    const cashOut = cashTotal(data, "out", period);
    return { month, revenue: revenue(data, period), expenses: operatingExpenses(data, period), cashIn, cashOut, net: money(cashIn - cashOut) };
  });
}

const flowColumns = [column("month", "Month"), column("revenue", "Revenue", "money"), column("expenses", "Expenses", "money"),
  column("cashIn", "Cash In", "money"), column("cashOut", "Cash Out", "money"), column("net", "Net cash", "money")];

function revenueChart(rows) {
  return chart("Monthly revenue and expenses", "bar", rows.map((r) => r.month), [["Revenue", rows.map((r) => r.revenue)], ["Operating expenses", rows.map((r) => r.expenses)]]);
}

function cashChart(rows) {
  return chart("Cash In vs Cash Out", "bar", rows.map((r) => r.month), [["Cash In", rows.map((r) => r.cashIn)], ["Cash Out", rows.map((r) => r.cashOut)]]);
}

// Budgets are monthly, so whole months are compared.
function budgetTable(data, filters) {
  const months = monthsBetween(filters.period);
  const rows = [];
  for (const [line, label] of Object.entries(budgetLineLabels)) {
    const entries = data.budgets.filter((entry) => entry.line === line && months.includes(entry.month));
    const paid = sum(months, (month) => budgetActual(data, month, line));
    if (!entries.length && !paid) continue;
    const planned = entries.length ? sum(entries, (entry) => entry.amount) : null;
    rows.push({ line: label, planned, paid, remaining: planned === null ? null : money(planned - paid) });
  }
  return table("Budget overview (whole months)", [column("line", "Line"), column("planned", "Planned", "money"), column("paid", "Paid", "money"), column("remaining", "Remaining", "money")], rows);
}

// Expenses are not linked to tenders, so tender-filtered expenses and profit are unavailable.
function moneyCards(data, filters) {
  if (filters.tender) {
    const lines = data.invoices.filter((entry) => !entry.cancelled && entry.tenderId === filters.tender && inMonth(entry.date, filters.period));
    const sales = sum(lines.filter((e) => e.type === "sales"), (e) => e.amount);
    const returned = sum(lines.filter((e) => e.type === "return" && e.returnType === "customer"), (e) => e.amount);
    return [["Revenue", money(sales - returned), "money"], ["Expenses", null, "money", "Expenses are not recorded per tender."], ["Net profit", null, "money", "Needs expenses per tender."]];
  }
  const result = profit(data, filters.period);
  return [["Revenue", revenue(data, filters.period), "money"], ["Operating expenses", operatingExpenses(data, filters.period), "money"],
    ["Net profit", result.available ? result.netProfit : null, "money", result.available ? "" : result.reason]];
}

/* ---------- the reports ---------- */

function monthlyReport(data, filters) {
  const tenders = data.tenders.filter((t) => matches({ ...filters, product: "" }, t.createdAt, t.id));
  const operations = getOperations(data).filter((o) => matches({ ...filters, product: "" }, o.startDate, o.tenderId));
  const returns = data.inventoryReturns.filter((r) => matches({ ...filters, product: "" }, r.reportedDate, r.tenderId));
  const flow = cashFlowRows(data, filters);
  return {
    cards: [
      ["Operations", operations.length, "number"], ["Completed operations", operations.filter((o) => o.state === "Completed").length, "number"],
      ["Tenders created", tenders.length, "number"], ["Returned units", sum(returns, (r) => r.quantity), "number"],
      ...moneyCards(data, filters),
      ["Owed to the company", outstanding(data, "sales"), "money", "As of today"], ["Company owes", outstanding(data, "purchase"), "money", "As of today"]
    ],
    charts: filters.tender ? [] : [revenueChart(flow), cashChart(flow)],
    tables: [table("Operations", operationColumns, operations), ...(filters.tender ? [] : [table("Cash flow", flowColumns, flow), budgetTable(data, filters)])],
    notes: ["An operation is one supply order. It is completed when every required component is delivered.", "Net profit is revenue minus cost of sales and operating expenses."]
  };
}

function financialReport(data, filters) {
  const invoices = getInvoices(data).filter((i) => matches({ ...filters, product: "" }, i.date, i.tenderId)
    && (!filters.category || i.category === filters.category) && (!filters.type || i.type === filters.type));
  const active = invoices.filter((i) => !i.cancelled);
  const total = (type) => sum(active.filter((i) => i.type === type), (i) => i.amount);
  const flow = cashFlowRows(data, filters);
  const limited = filters.tender || filters.category || filters.type;
  return {
    cards: [["Sales invoices", total("sales"), "money"], ["Purchase invoices", total("purchase"), "money"], ["Return invoices", total("return"), "money"],
      ["Balance due on listed invoices", sum(active.filter((i) => invoiceBalance(data, i) > 0), (i) => invoiceBalance(data, i)), "money"],
      ...(limited ? [] : [["Operating expenses", operatingExpenses(data, filters.period), "money"], ["Cash In", cashTotal(data, "in", filters.period), "money"], ["Cash Out", cashTotal(data, "out", filters.period), "money"]])],
    charts: limited ? [] : [revenueChart(flow)],
    tables: [table("Invoices", [column("number", "Invoice"), column("date", "Date", "date"), column("type", "Type"), column("category", "Category"), column("party", "Manufacturer / Public Sector Company"),
      column("amount", "Amount", "money"), column("balance", "Balance due", "money"), column("status", "Status")],
    invoices.map((i) => ({ number: i.number, date: i.date, type: invoiceTypeLabels[i.type], category: categoryLabels[i.category], party: i.partyName, amount: i.amount,
      balance: i.type === "return" ? null : invoiceBalance(data, i), status: invoiceStatusLabels[invoiceStatus(data, i)] }))),
    ...(limited ? [] : [table("Monthly financial summary", flowColumns, flow)])],
    notes: ["Cancelled invoices are listed but not added to totals.", ...(limited ? ["Expense and cash totals are hidden because they cannot be filtered by tender, category, or invoice type."] : [])]
  };
}

/* ---------- report list ---------- */

const reportList = {
  "report-monthly": { title: "Monthly Report", about: "Operations, money, returns, budget and cash flow.", filters: ["tender"], build: monthlyReport, monthly: true },
  "report-financial": { title: "Print Monthly Financial Reports", about: "Invoices, amounts due and expenses.", filters: ["tender", "category", "invoiceType"], build: financialReport }
};

Object.assign(window.ESTS, { productName, monthsBetween, getOperations, reportList });
})();
