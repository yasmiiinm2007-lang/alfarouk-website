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
    notes: ["An operation is one supply order. It is completed when every required component is delivered.", "Net profit is revenue minus cost of sales and operating expenses. See Profit & Loss for the cost of sales."]
  };
}

function tenderReport(data, filters) {
  const tenders = data.tenders.filter((t) => matches({ ...filters, product: "" }, t.createdAt, t.id));
  const statusRows = countBy(tenders, "status", tenderStatusLabels);
  const rows = tenders.map((t) => ({ number: t.tenderNumber, name: t.name, organization: t.organization, created: t.createdAt.slice(0, 10), deadline: t.deadline, status: tenderStatusLabels[t.status] }));
  const decided = tenders.filter((t) => ["awarded", "rejected"].includes(t.status)).length;
  return {
    cards: [["Tenders", tenders.length, "number"], ["Active tenders", tenders.filter((t) => ["new", "under-review", "pricing", "submitted"].includes(t.status)).length, "number"],
      ["Award rate", percent(tenders.filter((t) => t.status === "awarded").length, decided), "text", "No decided tenders in this period."]],
    charts: [chart("Tender status distribution", "doughnut", statusRows.map((r) => r.label), [["Tenders", statusRows.map((r) => r.count)]])],
    tables: [countTable("By status", statusRows), table("Tenders (by creation date)", [column("number", "Tender"), column("name", "Name"), column("organization", "Organization"),
      column("created", "Created", "date"), column("deadline", "Deadline", "date"), column("status", "Status")], rows)]
  };
}

function procurementReport(data, filters) {
  const requests = data.purchaseRequests.filter((r) => matches(filters, r.createdAt, r.tenderId, productName(componentOf(data, r.componentId))));
  const rows = requests.map((request) => {
    const purchase = data.purchases.find((entry) => entry.id === request.purchaseId);
    return {
      number: request.requestNumber, tender: tenderNumber(data, request.tenderId), product: productName(componentOf(data, request.componentId)),
      quantity: request.requestedQuantity, supplier: data.suppliers.find((s) => s.id === purchase?.supplierId)?.name || "—",
      value: purchase ? purchase.totalPrice : null, status: requestStatusLabels[request.status]
    };
  });
  return {
    cards: [["Purchase requests", requests.length, "number"], ["Not yet handed to warehouse", requests.filter((r) => r.status !== "handed-over").length, "number"],
      ["Purchased value", sum(rows, (r) => r.value), "money"]],
    charts: [],
    tables: [countTable("Procurement status", countBy(requests, "status", requestStatusLabels)),
      table("Purchase requests", [column("number", "Request"), column("tender", "Tender"), column("product", "Product"), column("quantity", "Quantity", "number"),
        column("supplier", "Supplier"), column("value", "Purchase value", "money"), column("status", "Status")], rows)]
  };
}

function inventoryReport(data, filters) {
  const movements = data.stockMovements.filter((m) => matches(filters, m.movementDate, m.tenderId, productName(itemOf(data, m.itemId)))
    && (!filters.type || m.movementType === filters.type));
  const items = data.inventoryItems.filter((item) => (!filters.product || productName(item) === filters.product) && (!filters.tender || (item.tenderIds || []).includes(filters.tender)));
  const months = monthsBetween(filters.period);
  const total = (month, direction) => sum(movements.filter((m) => m.direction === direction && m.movementDate.startsWith(month)), (m) => m.quantity);
  const stockRows = items.map((i) => ({ number: i.productNumber, product: productName(i), onHand: i.currentQuantity, reserved: i.reservedQuantity, available: i.availableQuantity, minimum: i.minimumStock }));
  return {
    cards: [["Units in", sum(movements.filter((m) => m.direction === "in"), (m) => m.quantity), "number"], ["Units out", sum(movements.filter((m) => m.direction === "out"), (m) => m.quantity), "number"],
      ["Low or out of stock", items.filter((i) => i.stockStatus !== "in-stock").length, "number", "As of today"]],
    charts: [chart("Inventory movement trends", "line", months, [["Stock In", months.map((m) => total(m, "in"))], ["Stock Out", months.map((m) => total(m, "out"))]])],
    tables: [
      table("Stock movements", [column("date", "Date", "date"), column("product", "Product"), column("type", "Movement"), column("quantity", "Quantity", "number"), column("document", "Document"), column("tender", "Tender")],
        movements.map((m) => ({ date: m.movementDate, product: productName(itemOf(data, m.itemId)), type: m.movementType.replaceAll("-", " "), quantity: m.quantity, document: m.relatedDocument, tender: tenderNumber(data, m.tenderId) }))),
      table("Low stock items (today)", [column("number", "Product ID"), column("product", "Product"), column("available", "Available", "number"), column("minimum", "Minimum stock", "number")],
        stockRows.filter((r) => r.available <= r.minimum)),
      table("Current stock (today)", [column("number", "Product ID"), column("product", "Product"), column("onHand", "On hand", "number"), column("reserved", "Reserved", "number"), column("available", "Available", "number")], stockRows)
    ]
  };
}

function returnsReport(data, filters) {
  const customer = data.inventoryReturns.filter((r) => matches(filters, r.reportedDate, r.tenderId, productName(itemOf(data, r.itemId))));
  const factory = data.factoryReturns.filter((r) => matches(filters, r.returnDate, r.tenderId, productName(itemOf(data, r.itemId))));
  const delivered = data.deliveryOrders.filter((d) => matches(filters, d.actualDate || d.deliveryDate, d.tenderId, productName(itemOf(data, d.itemId))));
  const months = monthsBetween(filters.period);
  const byMonth = (list, key) => months.map((month) => sum(list.filter((r) => r[key].startsWith(month)), (r) => r.quantity));
  const returnedFromThese = sum(data.inventoryReturns.filter((r) => delivered.some((d) => d.id === r.deliveryOrderId)), (r) => r.quantity);
  return {
    cards: [["Units returned by organizations", sum(customer, (r) => r.quantity), "number"], ["Units returned to factories", sum(factory, (r) => r.quantity), "number"],
      ["Return rate", percent(returnedFromThese, sum(delivered, getDeliveredQuantity)), "text", "No deliveries in this period."]],
    charts: [chart("Returns analysis", "bar", months, [["From organizations", byMonth(customer, "reportedDate")], ["To factories", byMonth(factory, "returnDate")]])],
    tables: [
      table("Returns from organizations", [column("number", "Return"), column("date", "Reported", "date"), column("product", "Product"), column("quantity", "Quantity", "number"), column("status", "Status"), column("reason", "Reason")],
        customer.map((r) => ({ number: r.returnNumber, date: r.reportedDate, product: productName(itemOf(data, r.itemId)), quantity: r.quantity, status: r.status.replaceAll("-", " "), reason: r.reason }))),
      table("Returns to factories", [column("number", "Return"), column("date", "Date", "date"), column("product", "Product"), column("quantity", "Quantity", "number"), column("supplier", "Factory / supplier")],
        factory.map((r) => ({ number: r.returnNumber, date: r.returnDate, product: productName(itemOf(data, r.itemId)), quantity: r.quantity, supplier: data.suppliers.find((s) => s.id === r.supplierId)?.name || "—" })))
    ],
    notes: ["Return rate = units returned from the listed period's deliveries ÷ units handed over in those deliveries."]
  };
}

function deliveryReport(data, filters) {
  const orders = data.deliveryOrders.filter((d) => matches(filters, d.expectedDate || d.deliveryDate, d.tenderId, productName(itemOf(data, d.itemId)))
    && (!filters.status || d.status === filters.status));
  const arrived = orders.filter((d) => d.actualDate && d.expectedDate);
  const delayed = orders.filter((d) => d.delay || d.status === "delayed" || isOverdue(d));
  const penalties = delayed.filter((d) => d.delay?.penaltyAmount);
  return {
    cards: [["Delivery orders", orders.length, "number"], ["Pending deliveries", orders.filter((d) => openStatuses.includes(d.status)).length, "number"],
      ["Delayed shipments", delayed.length, "number"], ["On-time rate", percent(arrived.filter((d) => d.actualDate <= d.expectedDate).length, arrived.length), "text", "No completed deliveries to measure."],
      ["Penalties entered", sum(penalties, (d) => d.delay.penaltyAmount), "money"]],
    charts: [],
    tables: [countTable("Delivery status", countBy(orders, "status", deliveryStatusLabels)),
      table("Delivery orders (by expected date)", [column("number", "Order"), column("tender", "Tender"), column("product", "Product"), column("quantity", "Quantity", "number"),
        column("representative", "Representative"), column("expected", "Expected", "date"), column("actual", "Actual", "date"), column("status", "Status")],
      orders.map((d) => ({ number: d.deliveryNumber, tender: tenderNumber(data, d.tenderId), product: productName(itemOf(data, d.itemId)), quantity: d.quantity,
        representative: getRepresentativeName(d.representativeId), expected: d.expectedDate, actual: d.actualDate, status: deliveryStatusLabels[d.status] }))),
      table("Delayed shipments", [column("number", "Order"), column("reason", "Reason"), column("penalty", "Penalty status"), column("amount", "Amount", "money")],
        delayed.map((d) => ({ number: d.deliveryNumber, reason: d.delay?.reason || "Past expected date, no reason recorded", penalty: penaltyStatusLabels[d.delay?.penaltyStatus] || "Not assessed", amount: d.delay?.penaltyAmount || null })))]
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
    tables: [table("Invoices", [column("number", "Invoice"), column("date", "Date", "date"), column("type", "Type"), column("category", "Category"), column("party", "Supplier / organization"),
      column("amount", "Amount", "money"), column("balance", "Balance due", "money"), column("status", "Status")],
    invoices.map((i) => ({ number: i.number, date: i.date, type: invoiceTypeLabels[i.type], category: categoryLabels[i.category], party: i.partyName, amount: i.amount,
      balance: i.type === "return" ? null : invoiceBalance(data, i), status: invoiceStatusLabels[invoiceStatus(data, i)] }))),
    ...(limited ? [] : [table("Monthly financial summary", flowColumns, flow)])],
    notes: ["Cancelled invoices are listed but not added to totals.", ...(limited ? ["Expense and cash totals are hidden because they cannot be filtered by tender, category, or invoice type."] : [])]
  };
}

function cashReport(data, filters) {
  const list = activeTransactions(data).filter((t) => matches({ ...filters, product: "" }, t.date, t.tenderId) && (!filters.type || t.category === filters.type));
  const total = (direction, month = "") => sum(list.filter((t) => t.direction === direction && t.date.startsWith(month)), (t) => t.amount);
  const months = monthsBetween(filters.period);
  const rows = (direction) => list.filter((t) => t.direction === direction).map((t) => ({ number: t.number, date: t.date, type: transactionCategories[t.category].label,
    method: paymentMethodLabels[t.method], reference: t.reference || t.description, amount: t.amount }));
  const columns = [column("number", "Transaction"), column("date", "Date", "date"), column("type", "Type"), column("method", "Method"), column("reference", "Reference"), column("amount", "Amount", "money")];
  return {
    cards: [["Cash In", total("in"), "money"], ["Cash Out", total("out"), "money"], ["Net cash", money(total("in") - total("out")), "money"]],
    charts: [chart("Cash In vs Cash Out", "bar", months, [["Cash In", months.map((m) => total("in", m))], ["Cash Out", months.map((m) => total("out", m))]])],
    tables: [table("Cash In", columns, rows("in")), table("Cash Out", columns, rows("out"))],
    notes: ["Cancelled transactions are not included."]
  };
}

function profitReport(data, filters) {
  const rows = monthsBetween(filters.period).map((month) => {
    const period = monthInside(month, filters.period);
    const result = profit(data, period);
    return { month, revenue: revenue(data, period), cost: result.available ? result.costOfSales : null, gross: result.available ? result.grossProfit : null,
      expenses: operatingExpenses(data, period), net: result.available ? result.netProfit : null, note: result.available ? "" : result.reason };
  });
  const whole = profit(data, filters.period);
  const unavailable = whole.available ? "" : whole.reason;
  return {
    cards: [["Revenue", revenue(data, filters.period), "money"], ["Cost of sales", whole.available ? whole.costOfSales : null, "money", unavailable],
      ["Gross profit", whole.available ? whole.grossProfit : null, "money", unavailable], ["Operating expenses", operatingExpenses(data, filters.period), "money"],
      ["Net profit (before any tax)", whole.available ? whole.netProfit : null, "money", unavailable]],
    charts: rows.some((r) => r.net !== null) ? [chart("Monthly profit trends", "line", rows.map((r) => r.month), [["Gross profit", rows.map((r) => r.gross)], ["Net profit", rows.map((r) => r.net)]])] : [],
    tables: [table("Profit and loss by month", [column("month", "Month"), column("revenue", "Revenue", "money"), column("cost", "Cost of sales", "money"), column("gross", "Gross profit", "money"),
      column("expenses", "Expenses", "money"), column("net", "Net profit", "money"), column("note", "Note")], rows)]
  };
}

/* ---------- report list ---------- */

const reportList = {
  "report-monthly": { title: "Monthly Report", about: "Operations, money, returns, budget and cash flow.", filters: ["tender"], build: monthlyReport, monthly: true },
  "report-tenders": { title: "Tender report", about: "Tender status and award rate.", filters: ["tender"], build: tenderReport },
  "report-procurement": { title: "Procurement report", about: "Purchase requests and purchased value.", filters: ["tender", "product"], build: procurementReport },
  "report-inventory": { title: "Inventory report", about: "Stock movements and low stock.", filters: ["tender", "product", "movementType"], build: inventoryReport },
  "report-returns": { title: "Returns report", about: "Organization and factory returns.", filters: ["tender", "product"], build: returnsReport },
  "report-delivery": { title: "Delivery report", about: "Pending, delayed and on-time deliveries.", filters: ["tender", "product", "status"], build: deliveryReport },
  "report-financial": { title: "Print Monthly Financial Reports", about: "Invoices, amounts due and expenses.", filters: ["tender", "category", "invoiceType"], build: financialReport },
  "report-cash": { title: "Cash In / Cash Out report", about: "Money received and paid.", filters: ["tender", "transactionType"], build: cashReport },
  "report-profit": { title: "Profit & Loss report", about: "Revenue, cost, expenses and profit.", filters: [], build: profitReport }
};

Object.assign(window.ESTS, { productName, monthsBetween, getOperations, reportList });
})();
