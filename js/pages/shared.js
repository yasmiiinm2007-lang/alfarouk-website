// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { createElement } = window.ESTS;

function addPageHeader(container, title, subtitle, actions = []) {
  const header = createElement("section", "page-header");
  const copy = createElement("div");
  copy.append(createElement("div", "eyebrow", "ELECTRONICS SUPPLY AND TENDER SYSTEM"));
  copy.append(createElement("h1", "", title));
  copy.append(createElement("p", "", subtitle));
  header.append(copy);

  if (actions.length) {
    const actionWrap = createElement("div", "page-header-actions");
    for (const action of actions) actionWrap.append(action);
    header.append(actionWrap);
  }
  container.append(header);
  return header;
}

function makeButton(label, onClick, style = "button button-secondary", title = "") {
  const button = createElement("button", style, label);
  button.type = "button";
  if (title) button.title = title;
  button.addEventListener("click", onClick);
  return button;
}

function makePanel(title, subtitle = "") {
  const panel = createElement("section", "workflow-panel");
  const heading = createElement("div", "workflow-panel-heading");
  const copy = createElement("div");
  copy.append(createElement("h2", "", title));
  if (subtitle) copy.append(createElement("p", "", subtitle));
  heading.append(copy);
  panel.append(heading);
  return panel;
}

function makeStatusBadge(status, label = "") {
  const classByStatus = {
    new: "status-neutral", "under-review": "status-info", pricing: "status-info", submitted: "status-info",
    awarded: "status-success", rejected: "status-danger", "not-started": "status-neutral",
    pending: "status-info", delivered: "status-warning", closed: "status-success",
    assigned: "status-info", available: "status-success", selected: "status-success", "price-selected": "status-success",
    purchased: "status-warning", "handed-over": "status-success", pending: "status-warning", received: "status-success",
    "in-stock": "status-success", "low-stock": "status-warning", "out-of-stock": "status-danger",
    "inspection-pending": "status-warning", mixed: "status-warning", defective: "status-danger",
    "awaiting-receipt": "status-info", "pending-inspection": "status-warning", "inspected-usable": "status-success",
    "inspected-defective": "status-danger", "returned-to-factory": "status-success", "damaged-in-warehouse": "status-danger",
    "partially-returned-to-factory": "status-warning", "inspected-mixed": "status-warning", outdated: "status-neutral", ready: "status-neutral", "in-transit": "status-warning", delayed: "status-danger", delivered: "status-success",
    "partially-delivered": "status-warning", returned: "status-danger", cancelled: "status-neutral", unavailable: "status-danger", matched: "status-success", "pending-adjustment": "status-warning", adjusted: "status-info",
    in: "status-success", out: "status-warning", transfer: "status-info"
  };
  const badge = createElement("span", `status-badge ${classByStatus[status] || "status-neutral"}`, label || status.replaceAll("-", " "));
  return badge;
}

function formatDemoMoney(amount) {
  const safeAmount = Number(amount || 0);
  return `EGP ${safeAmount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function dateLabel(dateValue) {
  if (!dateValue) return "—";
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateValue;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function renderDataTable({ container, rows, columns, searchPlaceholder = "Search records", filters = [], pageSize = 8, emptyTitle = "No records found", emptyText = "Records will appear here when they are added.", initialSort = "", initialDirection = 1 }) {
  const toolbar = createElement("div", "table-toolbar");
  const filterRow = createElement("div", "filter-row");
  const search = createElement("input", "text-input table-search");
  search.type = "search";
  search.placeholder = searchPlaceholder;
  search.setAttribute("aria-label", searchPlaceholder);
  filterRow.append(search);

  const filterInputs = [];
  for (const filter of filters) {
    const select = createElement("select", "select-input table-filter");
    select.setAttribute("aria-label", filter.label);
    const allOption = createElement("option", "", filter.label);
    allOption.value = "";
    select.append(allOption);
    for (const optionValue of filter.options) {
      const option = createElement("option", "", filter.labelFor ? filter.labelFor(optionValue) : optionValue.replaceAll("-", " "));
      option.value = optionValue;
      select.append(option);
    }
    filterRow.append(select);
    filterInputs.push({ config: filter, select });
  }
  toolbar.append(filterRow);
  container.append(toolbar);

  const tableWrap = createElement("div", "table-wrap");
  const table = createElement("table", "data-table");
  const head = createElement("thead");
  const headerRow = createElement("tr");
  let sortKey = initialSort;
  let sortDirection = initialDirection;

  for (const column of columns) {
    const th = createElement("th", "", column.label);
    th.scope = "col";
    if (column.sortable !== false) {
      th.classList.add("sortable-heading");
      th.tabIndex = 0;
      th.setAttribute("role", "button");
      th.addEventListener("click", () => {
        if (sortKey === column.key) sortDirection *= -1;
        else { sortKey = column.key; sortDirection = 1; }
        renderRows();
      });
      th.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          th.click();
        }
      });
    }
    headerRow.append(th);
  }
  head.append(headerRow);
  table.append(head);
  const body = createElement("tbody");
  table.append(body);
  tableWrap.append(table);
  container.append(tableWrap);

  const footer = createElement("div", "table-footer");
  const summary = createElement("span", "");
  const pagination = createElement("div", "table-pagination");
  const previous = createElement("button", "pagination-button", "‹");
  previous.type = "button";
  previous.setAttribute("aria-label", "Previous page");
  const pageText = createElement("span", "pagination-current");
  const next = createElement("button", "pagination-button", "›");
  next.type = "button";
  next.setAttribute("aria-label", "Next page");
  pagination.append(previous, pageText, next);
  footer.append(summary, pagination);
  container.append(footer);

  let currentPage = 1;
  previous.addEventListener("click", () => { currentPage -= 1; renderRows(); });
  next.addEventListener("click", () => { currentPage += 1; renderRows(); });
  search.addEventListener("input", () => { currentPage = 1; renderRows(); });
  for (const filter of filterInputs) filter.select.addEventListener("change", () => { currentPage = 1; renderRows(); });

  function renderRows() {
    let visibleRows = rows.filter((row) => {
      const matchesSearch = !search.value.trim() || (row.searchText || JSON.stringify(row)).toLowerCase().includes(search.value.trim().toLowerCase());
      const matchesFilters = filterInputs.every(({ config, select }) => !select.value || config.match(row, select.value));
      return matchesSearch && matchesFilters;
    });

    if (sortKey) {
      const column = columns.find((item) => item.key === sortKey);
      // Columns without sortValue sort by the record's own field.
      const valueOf = column?.sortValue || ((row) => row[column.key] ?? "");
      if (column) visibleRows.sort((a, b) => String(valueOf(a)).localeCompare(String(valueOf(b)), undefined, { numeric: true }) * sortDirection);
    }

    const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize));
    currentPage = Math.min(currentPage, totalPages);
    const startAt = (currentPage - 1) * pageSize;
    const pageRows = visibleRows.slice(startAt, startAt + pageSize);
    body.replaceChildren();

    if (pageRows.length === 0) {
      const row = createElement("tr");
      const cell = createElement("td", "empty-table-cell");
      cell.colSpan = columns.length;
      const empty = createElement("div", "workflow-empty");
      empty.append(createElement("strong", "", emptyTitle));
      empty.append(createElement("span", "", emptyText));
      cell.append(empty);
      row.append(cell);
      body.append(row);
    } else {
      for (const record of pageRows) {
        const row = createElement("tr", record.rowClass || "");
        for (const column of columns) {
          const cell = createElement("td", column.cellClass || "");
          const value = column.render ? column.render(record) : (record[column.key] ?? "—");
          if (value instanceof Node) cell.append(value);
          else cell.textContent = String(value);
          row.append(cell);
        }
        body.append(row);
      }
    }

    summary.textContent = `${visibleRows.length} record${visibleRows.length === 1 ? "" : "s"}`;
    pageText.textContent = `Page ${visibleRows.length ? currentPage : 0} of ${visibleRows.length ? totalPages : 0}`;
    previous.disabled = currentPage <= 1 || visibleRows.length === 0;
    next.disabled = currentPage >= totalPages || visibleRows.length === 0;
  }

  renderRows();
  return { toolbar, renderRows };
}

Object.assign(window.ESTS, { addPageHeader, makeButton, makePanel, makeStatusBadge, formatDemoMoney, dateLabel, renderDataTable });
})();
