// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { categoryLabels, invoiceTypeLabels, transactionCategories } = window.ESTS;
const { deliveryStatusLabels } = window.ESTS;
const { canAccessPage } = window.ESTS;
const { getAccountingData } = window.ESTS;
const { productName, reportList } = window.ESTS;
const { localToday } = window.ESTS;
const { createElement } = window.ESTS;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel } = window.ESTS;

let openCharts = [];

/* ---------- filters ---------- */

// Month wins over year, year over the From/To boxes. Default: this month or this year.
// Month periods end on "-31" so date comparisons work. Show the real last day.
function lastDayOfMonth(date) {
  const [year, month] = date.split("-").map(Number);
  return `${date.slice(0, 7)}-${new Date(year, month, 0).getDate()}`;
}

function readPeriod(params, monthly) {
  const today = localToday();
  const month = params.get("month");
  const year = params.get("year");
  if (month) return { from: `${month}-01`, to: `${month}-31` };
  if (year) return { from: `${year}-01-01`, to: `${year}-12-31` };
  if (params.get("from") || params.get("to")) return { from: params.get("from") || "2000-01-01", to: params.get("to") || today };
  const start = monthly ? today.slice(0, 7) : today.slice(0, 4);
  return monthly ? { from: `${start}-01`, to: `${start}-31` } : { from: `${start}-01-01`, to: `${start}-12-31` };
}

function readFilters(params, report) {
  return {
    period: readPeriod(params, report.monthly), tender: params.get("tender") || "", product: params.get("product") || "",
    status: params.get("status") || "", category: params.get("category") || "",
    type: params.get("movementType") || params.get("invoiceType") || params.get("transactionType") || ""
  };
}

// The choices for each drop-down filter, as [value, label] pairs.
function filterChoices(data, name) {
  if (name === "tender") return data.tenders.map((t) => [t.id, `${t.tenderNumber} · ${t.name}`]);
  if (name === "product") return [...new Set([...data.inventoryItems, ...data.components].map(productName))].sort().map((value) => [value, value]);
  if (name === "movementType") return [...new Set(data.stockMovements.map((m) => m.movementType))].map((value) => [value, value.replaceAll("-", " ")]);
  if (name === "status") return Object.entries(deliveryStatusLabels);
  if (name === "category") return Object.entries(categoryLabels);
  if (name === "invoiceType") return Object.entries(invoiceTypeLabels);
  return Object.entries(transactionCategories).map(([value, rule]) => [value, rule.label]);
}

const filterNames = { tender: "Tender", product: "Product", movementType: "Movement type", status: "Delivery status", category: "Invoice category", invoiceType: "Invoice type", transactionType: "Transaction type" };

function makeField(labelText, control) {
  const label = createElement("label", "report-filter", labelText);
  label.append(control);
  return label;
}

function makeInput(type, value) {
  const input = createElement("input", "text-input");
  input.type = type;
  input.value = value || "";
  return input;
}

function makeSelect(choices, value, allLabel) {
  const select = createElement("select", "select-input");
  for (const [optionValue, text] of [["", allLabel], ...choices]) {
    const option = createElement("option", "", text);
    option.value = optionValue;
    select.append(option);
  }
  select.value = value || "";
  return select;
}

// Filters are kept in the page address, so a filtered report can be refreshed or printed.
function filterBar(context, data, report) {
  const { params, pageId, navigate } = context;
  const bar = createElement("section", "report-filters");
  const current = Object.fromEntries(params);
  const apply = (changes) => navigate(pageId, { ...current, ...changes });
  const add = (label, control, changes) => {
    control.addEventListener("change", () => apply(changes(control.value)));
    bar.append(makeField(label, control));
  };

  add("Month", makeInput("month", current.month), (month) => ({ month, year: "", from: "", to: "" }));
  const thisYear = Number(localToday().slice(0, 4));
  add("Year", makeSelect([thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => [String(y), String(y)]), current.year, "Any year"), (year) => ({ year, month: "", from: "", to: "" }));
  add("From", makeInput("date", current.from), (from) => ({ from, month: "", year: "" }));
  add("To", makeInput("date", current.to), (to) => ({ to, month: "", year: "" }));
  for (const name of report.filters) {
    add(filterNames[name], makeSelect(filterChoices(data, name), current[name], "All"), (value) => ({ [name]: value }));
  }
  bar.append(makeButton("Reset filters", () => navigate(pageId)));
  return bar;
}

function describeFilters(data, report, filters, params) {
  const parts = [`Period: ${dateLabel(filters.period.from)} to ${filters.period.to.endsWith("-31") ? dateLabel(lastDayOfMonth(filters.period.to)) : dateLabel(filters.period.to)}`];
  for (const name of report.filters) {
    const value = params.get(name);
    if (value) parts.push(`${filterNames[name]}: ${filterChoices(data, name).find(([key]) => key === value)?.[1] || value}`);
  }
  return parts.join(" · ");
}

/* ---------- showing values ---------- */

function showValue(value, format) {
  if (value === null || value === undefined || value === "") return format === "date" || format === "text" ? "—" : "Not available";
  if (format === "money") return formatDemoMoney(value);
  if (format === "date") return dateLabel(value);
  return String(value);
}

function drawCards(container, cards) {
  const grid = createElement("section", "workflow-card-grid finance-cards");
  for (const [label, value, format, note] of cards) {
    const card = createElement("article", "workflow-stat-card");
    const missing = value === null;
    card.append(createElement("span", "", label), createElement("strong", missing ? "is-unavailable" : "", missing ? "Not available" : showValue(value, format)));
    if (note && (missing || note === "As of today")) card.append(createElement("p", "", note));
    grid.append(card);
  }
  container.append(grid);
}

// Plain tables show every row, so printing never hides records behind pages.
function drawTable(container, section) {
  const panel = makePanel(section.title, `${section.rows.length} record${section.rows.length === 1 ? "" : "s"}`);
  if (!section.rows.length) {
    panel.append(createElement("p", "panel-subtitle", "No records for these filters."));
  } else {
    const wrap = createElement("div", "table-wrap");
    const table = createElement("table", "data-table report-table");
    const head = createElement("tr");
    for (const col of section.columns) head.append(createElement("th", "", col.label));
    const body = createElement("tbody");
    for (const record of section.rows) {
      const row = createElement("tr");
      for (const col of section.columns) row.append(createElement("td", "", showValue(record[col.key], col.format)));
      body.append(row);
    }
    const thead = createElement("thead");
    thead.append(head);
    table.append(thead, body);
    wrap.append(table);
    panel.append(wrap);
  }
  container.append(panel);
}

/* ---------- charts ---------- */

const chartColors = ["#0080c0", "#d98c1f", "#198267", "#8a5cc2", "#b34545", "#7a8a99"];

function drawChart(container, spec) {
  const panel = makePanel(spec.title);
  const values = spec.series.flatMap(([, list]) => list);
  if (!values.some((value) => value)) {
    panel.append(createElement("p", "panel-subtitle", "No data for these filters."));
    container.append(panel);
    return;
  }
  const box = createElement("div", "chart-box");
  const canvas = createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${spec.title}. The same figures are listed in the tables below.`);
  box.append(canvas);
  panel.append(box);
  container.append(panel);
  if (!window.Chart) { box.replaceChildren(createElement("p", "panel-subtitle", "The chart library could not load.")); return; }

  const round = spec.type === "doughnut";
  const textColor = getComputedStyle(document.documentElement).getPropertyValue("--text-secondary").trim();
  openCharts.push(new window.Chart(canvas, {
    type: spec.type,
    data: {
      labels: spec.labels,
      datasets: spec.series.map(([label, list], index) => ({
        label, data: list,
        backgroundColor: round ? chartColors : chartColors[index],
        borderColor: round ? "#ffffff" : chartColors[index]
      }))
    },
    options: {
      maintainAspectRatio: false, animation: false,
      plugins: { legend: { labels: { color: textColor } } },
      scales: round ? {} : { x: { ticks: { color: textColor } }, y: { beginAtZero: true, ticks: { color: textColor } } }
    }
  }));
}

/* ---------- export ---------- */

// Quotes each value. Text starting with = + - @ gets an apostrophe so Excel does not run it as a formula.
function csvCell(value) {
  let text = value === null || value === undefined ? "Not available" : String(value);
  if (typeof value === "string" && /^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function buildCsv(title, filterText, result) {
  const lines = [[title], [filterText], ["Demo data. Amounts in EGP."], [], ["Summary"]];
  for (const [label, value] of result.cards) lines.push([label, value]);
  for (const section of result.tables) {
    lines.push([], [section.title], section.columns.map((col) => col.label));
    for (const record of section.rows) lines.push(section.columns.map((col) => (col.format === "text" || col.format === "date") ? record[col.key] || "" : record[col.key]));
  }
  return lines.map((line) => line.map(csvCell).join(",")).join("\r\n");
}

function downloadCsv(fileName, text) {
  // The first character (BOM) tells Excel the file is UTF-8, so Arabic text stays readable.
  const link = createElement("a");
  link.href = URL.createObjectURL(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }));
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
}

/* ---------- pages ---------- */

function renderReportsDashboard(context) {
  const { container, user, navigate } = context;
  addPageHeader(container, "Reports", "Choose a report. Every figure is calculated from the saved demo records.");
  const grid = createElement("section", "report-links");
  for (const [pageId, report] of Object.entries(reportList)) {
    if (!canAccessPage(user.roleId, pageId)) continue;
    const link = makeButton("", () => navigate(pageId), "workflow-link-card");
    const copy = createElement("span");
    copy.append(createElement("strong", "", report.title), createElement("span", "", report.about));
    link.append(copy);
    grid.append(link);
  }
  container.append(grid);
}

function renderReport(context, report) {
  const { container, pageId, params } = context;
  const data = getAccountingData();
  const filters = readFilters(params, report);
  const validPeriod = filters.period.from <= filters.period.to;
  const result = validPeriod ? report.build(data, filters) : null;
  const filterText = describeFilters(data, report, filters, params);

  addPageHeader(container, report.title, report.about, result ? [
    makeButton("Export CSV", () => downloadCsv(`${pageId}-${filters.period.from}-${localToday()}.csv`, buildCsv(report.title, filterText, result))),
    makeButton(pageId === "report-financial" ? "Print Monthly Financial Reports" : "Print report", () => window.print(), "button button-primary")
  ] : []);
  container.append(filterBar(context, data, report));

  if (!result) {
    container.append(createElement("p", "dashboard-callout", "The From date is after the To date. Change one of them."));
    return;
  }
  const heading = createElement("div", "report-print-heading");
  heading.append(createElement("h1", "", `Electronics Supply and Tender System · ${report.title}`), createElement("p", "", `Demo data · printed ${dateLabel(localToday())}`));
  container.append(heading, createElement("p", "report-filter-text", filterText));
  drawCards(container, result.cards);
  for (const spec of result.charts) drawChart(container, spec);
  for (const section of result.tables) drawTable(container, section);
  for (const note of result.notes || []) container.append(createElement("p", "report-note", note));
}

const reportPageIds = new Set(["reports", ...Object.keys(reportList)]);

function renderReportPage(context) {
  // Old charts must be destroyed before the page is rebuilt.
  for (const chart of openCharts) chart.destroy();
  openCharts = [];
  context.container.replaceChildren();
  const report = reportList[context.pageId];
  if (report) renderReport(context, report);
  else renderReportsDashboard(context);
}

Object.assign(window.ESTS, { buildCsv, reportPageIds, renderReportPage });
})();
