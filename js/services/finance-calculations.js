// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};

// Every money formula is here. These functions only read data; they never save anything.
// Balances are calculated each time from invoices and payments, so they cannot drift apart.

function money(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function sum(list, getValue) {
  return money(list.reduce((total, entry) => total + Number(getValue(entry) || 0), 0));
}

// A period is "2026-12" (month), "2026" (year), or { from, to } for a date range.
function inMonth(date, period) {
  const day = String(date || "").slice(0, 10);
  if (typeof period === "string") return day.startsWith(period);
  return Boolean(day) && day >= period.from && day <= period.to;
}

function activeTransactions(data) {
  return (data.transactions || []).filter((entry) => entry.status !== "cancelled");
}

/* ---------- invoices in one common shape ---------- */

// Purchase invoices stay in their Phase 3 list; sales and return invoices are in data.invoices.
function getInvoices(data) {
  const purchases = data.purchaseInvoices.map((invoice) => {
    const purchase = data.purchases.find((entry) => entry.id === invoice.purchaseId);
    const component = data.components.find((entry) => entry.id === invoice.componentId);
    return {
      ...invoice, type: "purchase", number: invoice.invoiceNumber, date: invoice.invoiceDate,
      category: invoice.category || "purchase-delivery",
      partyName: data.suppliers.find((entry) => entry.id === invoice.supplierId)?.name || "—",
      items: invoice.items || [{ description: component?.name || "Components", quantity: purchase?.quantity || 1, unitPrice: money(invoice.amount / (purchase?.quantity || 1)) }]
    };
  });
  return [...purchases, ...(data.invoices || [])];
}

function getInvoice(data, invoiceId) {
  return getInvoices(data).find((entry) => entry.id === invoiceId) || null;
}

function creditNotesFor(data, invoiceId) {
  return (data.invoices || []).filter((entry) => entry.type === "return" && entry.originalInvoiceId === invoiceId && !entry.cancelled);
}

// Total money already paid against one invoice.
function paidAmount(data, invoiceId) {
  return sum(activeTransactions(data).filter((entry) => entry.invoiceId === invoiceId), (entry) => entry.amount);
}

// Positive: still to be paid. Negative: more was paid than is now due (after a return).
function invoiceBalance(data, invoice) {
  if (invoice.cancelled || invoice.type === "return") return 0;
  const notes = creditNotesFor(data, invoice.id);
  const credits = sum(notes, (note) => note.amount);
  const refunds = sum(notes, (note) => paidAmount(data, note.id));
  return money(invoice.amount - credits - paidAmount(data, invoice.id) + refunds);
}

function invoiceStatus(data, invoice) {
  if (invoice.cancelled) return "cancelled";
  if (invoice.type === "return") return "issued";
  const balance = invoiceBalance(data, invoice);
  if (balance < 0) return "credit-due";
  if (balance === 0) return "paid";
  return paidAmount(data, invoice.id) > 0 ? "partially-paid" : "unpaid";
}

function outstanding(data, type) {
  const open = getInvoices(data).filter((entry) => entry.type === type && invoiceBalance(data, entry) > 0);
  return sum(open, (entry) => invoiceBalance(data, entry));
}

/* ---------- monthly figures ---------- */

function returnNotes(data, month, returnType) {
  return (data.invoices || []).filter((entry) => entry.type === "return" && entry.returnType === returnType && !entry.cancelled && inMonth(entry.date, month));
}

// Revenue = sales invoices dated in the month, minus customer return invoices dated in the month.
function revenue(data, month) {
  const sales = (data.invoices || []).filter((entry) => entry.type === "sales" && !entry.cancelled && inMonth(entry.date, month));
  return money(sum(sales, (entry) => entry.amount) - sum(returnNotes(data, month, "customer"), (entry) => entry.amount));
}

function cashTotal(data, direction, month) {
  return sum(activeTransactions(data).filter((entry) => entry.direction === direction && inMonth(entry.date, month)), (entry) => entry.amount);
}

// Operating expenses = company expenses and salaries actually paid.
// Payments to factories are NOT expenses: they pay for stock.
function operatingExpenses(data, month) {
  return sum(activeTransactions(data).filter((entry) => ["expense", "salary"].includes(entry.category) && inMonth(entry.date, month)), (entry) => entry.amount);
}

// Average purchase price of one unit of a component, after factory return credits.
function averageUnitCost(data, componentId) {
  let amount = 0;
  let quantity = 0;
  for (const invoice of getInvoices(data)) {
    if (invoice.type !== "purchase" || invoice.cancelled || invoice.componentId !== componentId) continue;
    amount += Number(invoice.amount);
    quantity += Number(invoice.items[0].quantity);
    for (const note of creditNotesFor(data, invoice.id)) {
      amount -= Number(note.amount);
      quantity -= Number(note.items[0].quantity);
    }
  }
  return quantity > 0 ? money(amount / quantity) : null;
}

// Profit is shown only after the accountant turns on the cost definition, and only if every cost is known.
function profit(data, month) {
  if (!data.financeSettings?.useAverageCost) return { available: false, reason: "The cost of sales definition has not been configured." };
  const lines = (data.invoices || []).filter((entry) => !entry.cancelled && inMonth(entry.date, month)
    && (entry.type === "sales" || entry.type === "return" && entry.returnType === "customer"));
  let costOfSales = 0;
  for (const invoice of lines) {
    const unitCost = averageUnitCost(data, invoice.componentId);
    if (unitCost === null) return { available: false, reason: `No purchase cost is recorded for the product on ${invoice.number}.` };
    costOfSales += (invoice.type === "sales" ? 1 : -1) * unitCost * invoice.items[0].quantity;
  }
  const grossProfit = money(revenue(data, month) - costOfSales);
  return { available: true, costOfSales: money(costOfSales), grossProfit, netProfit: money(grossProfit - operatingExpenses(data, month)) };
}

function monthlySummary(data, month) {
  const cashIn = cashTotal(data, "in", month);
  const cashOut = cashTotal(data, "out", month);
  return {
    revenue: revenue(data, month), expenses: operatingExpenses(data, month), cashIn, cashOut, netCash: money(cashIn - cashOut),
    receivable: outstanding(data, "sales"), payable: outstanding(data, "purchase"), profit: profit(data, month)
  };
}

// What was actually paid from one budget line in a month.
function budgetActual(data, month, line) {
  return sum(activeTransactions(data).filter((entry) => entry.direction === "out" && inMonth(entry.date, month)
    && (entry.category === line || entry.category === "expense" && entry.expenseType === line)), (entry) => entry.amount);
}

/* ---------- quantities that still need an invoice ---------- */

function netInvoiced(data, deliveryId) {
  let quantity = 0;
  for (const invoice of data.invoices || []) {
    if (invoice.cancelled || invoice.deliveryOrderId !== deliveryId) continue;
    if (invoice.type === "sales") quantity += invoice.items[0].quantity;
    if (invoice.type === "return") quantity -= invoice.items[0].quantity;
  }
  return quantity;
}

// Units the organization kept: handed over minus returned.
function keptQuantity(data, delivery) {
  let quantity = Number(delivery.deliveredQuantity ?? (delivery.status === "delivered" ? delivery.quantity : 0));
  for (const record of data.inventoryReturns || []) {
    if (record.deliveryOrderId === delivery.id) quantity -= Number(record.quantity);
  }
  return Math.max(0, quantity);
}

function uninvoicedQuantity(data, delivery) {
  return Math.max(0, keptQuantity(data, delivery) - netInvoiced(data, delivery.id));
}

function creditedQuantity(data, returnRecordId) {
  return (data.invoices || []).filter((entry) => entry.type === "return" && entry.returnRecordId === returnRecordId && !entry.cancelled)
    .reduce((total, entry) => total + entry.items[0].quantity, 0);
}

// Returns that need a return invoice. Units returned before invoicing are never billed, so they need none.
function creditableReturns(data) {
  const choices = [];
  for (const record of data.inventoryReturns || []) {
    const delivery = data.deliveryOrders.find((entry) => entry.id === record.deliveryOrderId);
    if (!delivery) continue;
    const overInvoiced = netInvoiced(data, delivery.id) - keptQuantity(data, delivery);
    for (const original of (data.invoices || []).filter((entry) => entry.type === "sales" && !entry.cancelled && entry.deliveryOrderId === delivery.id)) {
      const stillOnInvoice = original.items[0].quantity - creditNotesFor(data, original.id).reduce((total, note) => total + note.items[0].quantity, 0);
      const quantity = Math.min(record.quantity - creditedQuantity(data, record.id), overInvoiced, stillOnInvoice);
      if (quantity > 0) choices.push({ returnType: "customer", record, number: record.returnNumber, original: { ...original }, quantity });
    }
  }
  for (const record of data.factoryReturns || []) {
    const original = getInvoice(data, record.purchaseInvoiceId);
    const quantity = record.quantity - creditedQuantity(data, record.id);
    if (original && !original.cancelled && quantity > 0) choices.push({ returnType: "factory", record, number: record.returnNumber, original, quantity });
  }
  return choices;
}

Object.assign(window.ERP, { money, inMonth, activeTransactions, getInvoices, getInvoice, paidAmount, invoiceBalance, invoiceStatus, outstanding, revenue, cashTotal, operatingExpenses, averageUnitCost, profit, monthlySummary, budgetActual, keptQuantity, uninvoicedQuantity, creditableReturns });
})();
