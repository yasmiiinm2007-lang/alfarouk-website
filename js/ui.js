// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};

function showToast(message) {
  const toastRegion = document.querySelector("#toastRegion");
  if (!toastRegion) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");

  const mark = document.createElement("span");
  mark.className = "toast-mark";
  mark.textContent = "✓";

  const text = document.createElement("span");
  text.className = "toast-message";
  text.textContent = message;

  toast.append(mark, text);
  toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 3400);
}

function renderModuleRows(container, moduleList) {
  if (!container) return;
  container.replaceChildren();

  for (const moduleItem of moduleList) {
    const row = document.createElement("div");
    row.className = "module-row";

    const symbol = document.createElement("span");
    symbol.className = "module-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = moduleItem.symbol;

    const name = document.createElement("span");
    name.className = "module-name";
    name.textContent = moduleItem.name;

    const state = document.createElement("span");
    state.className = "module-state";
    state.textContent = moduleItem.status === "planned" ? "Planned" : "Ready";

    row.append(symbol, name, state);
    container.append(row);
  }
}

function renderRoleNavigation(container, pageList, activePageId) {
  if (!container) return;
  container.replaceChildren();

  let currentGroup = "";
  for (const page of pageList) {
    if (page.group !== currentGroup) {
      currentGroup = page.group;
      const heading = document.createElement("div");
      heading.className = "nav-section-label";
      heading.textContent = currentGroup;
      container.append(heading);
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "nav-item";
    button.dataset.route = page.id;
    button.title = page.title;
    if (page.id === activePageId) {
      button.classList.add("is-active");
      button.setAttribute("aria-current", "page");
    }

    const icon = document.createElement("span");
    icon.className = "nav-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = page.icon;

    const label = document.createElement("span");
    label.className = "nav-text";
    label.textContent = page.title;
    button.append(icon, label);
    container.append(button);
  }
}

function makeElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderDashboard(container, dashboard) {
  container.replaceChildren();

  const heading = makeElement("section", "dashboard-heading");
  const headingCopy = document.createElement("div");
  headingCopy.append(makeElement("div", "eyebrow", "ELECTRONICS SUPPLY AND TENDER SYSTEM"));
  headingCopy.append(makeElement("h1", "", dashboard.heading));
  headingCopy.append(makeElement("p", "", dashboard.subtitle));
  heading.append(headingCopy, makeElement("span", "demo-data-label", dashboard.isLive ? "LIVE WORKSPACE · DEMO DATA" : "DEMO DATA · SAMPLE VALUES"));
  container.append(heading);

  const metricGrid = makeElement("section", "dashboard-kpis");
  metricGrid.setAttribute("aria-label", "Sample dashboard metrics");
  for (const metric of dashboard.metrics) {
    const card = makeElement("article", "kpi-card");
    card.append(makeElement("span", "kpi-icon", metric.icon));
    card.append(makeElement("span", "kpi-label", metric.label));
    card.append(makeElement("strong", "kpi-value", metric.value));
    card.append(makeElement("span", "kpi-detail", metric.detail));
    metricGrid.append(card);
  }
  container.append(metricGrid);

  const lower = makeElement("section", "dashboard-lower");
  const mainPanel = makeElement("article", "dashboard-panel");
  mainPanel.append(makeElement("h2", "", dashboard.panelTitle));
  mainPanel.append(makeElement("p", "panel-subtitle", dashboard.panelSubtitle));
  if (dashboard.chart) renderMonthlyChart(mainPanel, dashboard);
  if (dashboard.queues) renderQueueList(mainPanel, dashboard.queues, dashboard.isLive);

  const sidePanel = makeElement("article", "dashboard-panel");
  sidePanel.append(makeElement("h2", "", dashboard.sideTitle));
  sidePanel.append(makeElement("p", "panel-subtitle", dashboard.sideSubtitle || "Illustrative items · demo data"));
  const activityList = makeElement("div", "activity-list");
  for (const activity of dashboard.activities) {
    const row = makeElement("div", "activity-row");
    row.append(makeElement("span", "activity-icon", "•"));
    const copy = makeElement("span", "activity-copy");
    copy.append(makeElement("strong", "", activity.title));
    copy.append(makeElement("span", "", activity.detail));
    row.append(copy, makeElement("span", "activity-time", activity.time));
    activityList.append(row);
  }
  sidePanel.append(activityList);
  lower.append(mainPanel, sidePanel);
  container.append(lower);

  container.append(makeElement("div", "dashboard-callout", dashboard.isLive ? "Counts and activity on this page are calculated live from your browser-local demo records." : "All counts and money amounts on this page are illustrative demo values, not actual Al-Farouk business records."));
}

function renderMonthlyChart(panel, dashboard) {
  const chart = makeElement("div", "month-chart");
  const largestValue = Math.max(...dashboard.chart.map((row) => Math.max(row.first, row.second)));

  for (const monthData of dashboard.chart) {
    const row = makeElement("div", "month-row");
    row.append(makeElement("span", "month-label", monthData.month));
    const bars = makeElement("div", "month-bars");
    for (const [index, amount] of [monthData.first, monthData.second].entries()) {
      const track = makeElement("div", "month-bar-track");
      const bar = makeElement("div", index === 1 ? "month-bar is-secondary" : "month-bar");
      bar.style.width = `${Math.max(4, Math.round((amount / largestValue) * 100))}%`;
      track.append(bar);
      bars.append(track);
    }
    row.append(bars);
    chart.append(row);
  }

  panel.append(chart);
  const legend = makeElement("div", "chart-legend");
  for (const [index, label] of dashboard.chartLabels.entries()) {
    const item = makeElement("span", "legend-item");
    item.append(makeElement("span", index === 1 ? "legend-dot is-secondary" : "legend-dot"));
    item.append(document.createTextNode(label));
    legend.append(item);
  }
  panel.append(legend);
}

function renderQueueList(panel, queueList, isLive = false) {
  const list = makeElement("div", "queue-list");
  for (const item of queueList) {
    const row = document.createElement("div");
    const copy = makeElement("div", "queue-copy");
    copy.append(makeElement("span", "", item.label));
    copy.append(makeElement("strong", "", isLive ? String(item.value) : `${item.value} · demo`));
    const track = makeElement("div", "queue-track");
    const fill = makeElement("div", `queue-fill ${item.color}`.trim());
    fill.style.width = `${item.max ? Math.round((item.value / item.max) * 100) : 0}%`;
    track.append(fill);
    row.append(copy, track);
    list.append(row);
  }
  panel.append(list);
}

function renderPlaceholder(container, page) {
  container.replaceChildren();
  const placeholder = makeElement("section", "page-placeholder");
  placeholder.append(makeElement("span", "placeholder-symbol", page.icon));
  placeholder.append(makeElement("div", "eyebrow", "ROLE-RESTRICTED WORKSPACE"));
  placeholder.append(makeElement("h1", "", page.title));
  placeholder.append(makeElement("p", "", page.description));
  placeholder.append(makeElement("div", "placeholder-note", "Navigation and role access are active. This module’s business workflow will be implemented in a later phase."));
  container.append(placeholder);
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const themeIcon = document.querySelector("#themeIcon");
  const themeToggle = document.querySelector("#themeToggle");
  const loginThemeIcon = document.querySelector("#loginThemeIcon");
  const loginThemeToggle = document.querySelector("#loginThemeToggle");
  const darkMode = theme === "dark";

  if (themeIcon) themeIcon.textContent = darkMode ? "☼" : "◐";
  if (loginThemeIcon) loginThemeIcon.textContent = darkMode ? "☼" : "◐";
  if (themeToggle) {
    themeToggle.setAttribute("aria-label", darkMode ? "Switch to light mode" : "Switch to dark mode");
    themeToggle.title = darkMode ? "Switch to light mode" : "Switch to dark mode";
  }
  if (loginThemeToggle) {
    loginThemeToggle.setAttribute("aria-label", darkMode ? "Switch to light mode" : "Switch to dark mode");
    loginThemeToggle.title = darkMode ? "Switch to light mode" : "Switch to dark mode";
  }
}

function createElement(tagName, className = "", text = "") {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== "") element.textContent = text;
  return element;
}

function showFormDialog({ title, description = "", fields, submitLabel = "Save", onSubmit }) {
  const dialog = document.querySelector("#workflowDialog");
  const content = document.querySelector("#workflowDialogContent");
  content.replaceChildren();

  const heading = createElement("div", "dialog-heading");
  const titleGroup = createElement("div");
  titleGroup.append(createElement("div", "section-kicker", "WORKSPACE RECORD"));
  titleGroup.append(createElement("h2", "", title));
  const closeButton = createElement("button", "icon-button dialog-close", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close dialog");
  closeButton.addEventListener("click", () => dialog.close());
  heading.append(titleGroup, closeButton);
  content.append(heading);

  if (description) content.append(createElement("p", "dialog-description", description));

  const form = createElement("form", "workflow-form");
  form.noValidate = true;
  for (const field of fields) {
    const fieldWrap = createElement("div", field.wide ? "workflow-field field-wide" : "workflow-field");
    const label = createElement("label", "field-label", field.label);
    const fieldId = field.id || field.name;
    label.htmlFor = fieldId;
    fieldWrap.append(label);

    let input;
    if (field.type === "textarea") {
      input = createElement("textarea", "text-input workflow-textarea");
    } else if (field.type === "select") {
      input = createElement("select", "select-input");
      if (field.placeholder) {
        const placeholder = createElement("option", "", field.placeholder);
        placeholder.value = "";
        input.append(placeholder);
      }
      for (const optionData of field.options || []) {
        const option = createElement("option", "", optionData.label);
        option.value = optionData.value;
        input.append(option);
      }
    } else {
      input = createElement("input", "text-input");
      input.type = field.type || "text";
      if (field.type === "file") input.accept = field.accept || "*/*";
    }

    input.id = fieldId;
    input.name = field.name;
    input.required = Boolean(field.required);
    if (field.value !== undefined && field.type !== "file") input.value = field.value;
    if (field.placeholder && field.type !== "select") input.placeholder = field.placeholder;
    if (field.min !== undefined) input.min = field.min;
    if (field.step !== undefined) input.step = field.step;
    if (field.readOnly) input.readOnly = true;
    if (field.multiple && field.type === "file") input.multiple = true;
    fieldWrap.append(input);
    if (field.help) fieldWrap.append(createElement("span", "field-help", field.help));
    form.append(fieldWrap);
  }

  const actions = createElement("div", "dialog-actions workflow-dialog-actions");
  const cancelButton = createElement("button", "button button-secondary", "Cancel");
  cancelButton.type = "button";
  cancelButton.addEventListener("click", () => dialog.close());
  const submitButton = createElement("button", "button button-primary", submitLabel);
  submitButton.type = "submit";
  actions.append(cancelButton, submitButton);
  form.append(actions);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = {};
    for (const field of fields) {
      const input = form.elements.namedItem(field.name);
      values[field.name] = field.type === "file"
        ? Array.from(input.files).map((file) => file.name)
        : input.value;
    }
    const shouldClose = onSubmit(values, form);
    if (shouldClose !== false) dialog.close();
  });

  content.append(form);
  dialog.showModal();
  const firstField = form.querySelector("input:not([type='file']), select, textarea");
  if (firstField) firstField.focus();
}

function showConfirmDialog(message, onConfirm, title = "Please confirm") {
  const dialog = document.querySelector("#confirmDialog");
  const titleElement = document.querySelector("#confirmDialogTitle");
  const messageElement = document.querySelector("#confirmDialogMessage");
  const actionButton = document.querySelector("#confirmDialogAction");
  titleElement.textContent = title;
  messageElement.textContent = message;

  const cancel = () => dialog.close();
  for (const button of dialog.querySelectorAll("[data-confirm-cancel]")) {
    button.onclick = cancel;
  }
  actionButton.onclick = () => {
    dialog.close();
    onConfirm();
  };
  dialog.showModal();
}

Object.assign(window.ESTS, { showToast, renderModuleRows, renderRoleNavigation, renderDashboard, renderPlaceholder, setTheme, createElement, showFormDialog, showConfirmDialog });
})();
