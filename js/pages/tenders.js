// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { getInventoryData, getInventoryItemForComponent, getNetDelivered } = window.ESTS;
const { demoAccounts } = window.ESTS;
const { recordPscContact, recordCompanySubmission, addTenderComponent, createPurchaseRequest, createTender, getComponent, getPurchaseRequest, getTender, getWorkflowData, recordSupplyOrder, removeTenderComponent, selectManufacturerPrice, submitTenderBid, transitionTender, updateTender, updateTenderComponent, updateSupplyOrderStatus } = window.ESTS;
const { createElement, showConfirmDialog, showFormDialog } = window.ESTS;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel, makeStatusBadge, renderDataTable } = window.ESTS;

const tenderStatusLabels = {
  new: "New", "under-review": "Under review", pricing: "Pricing", submitted: "Submitted", awarded: "Awarded", rejected: "Rejected"
};
const executionStatusLabels = {
  "not-started": "Not started", pending: "Pending", delivered: "Delivered", closed: "Closed"
};
const availabilityOptions = [
  { value: "unknown", label: "Not checked" }, { value: "needs-pricing", label: "Needs pricing" },
  { value: "available", label: "Available" }, { value: "partial", label: "Partially available" }, { value: "unavailable", label: "Unavailable" }
];

function showResult(result, toast, successMessage, onSuccess) {
  if (!result.ok) {
    const messages = {
      "storage-unavailable": "Browser storage could not save this change.",
      "component-in-use": "This component is connected to a purchase request and cannot be removed.",
      "tender-not-awarded": "Record the tender award before creating its supply order.",
      "order-exists": "A supply order is already linked to this tender.",
      "invalid-transition": "That status change is not allowed in the current workflow.",
      "handover-incomplete": "The order can be completed after all purchase requests are handed over.",
      "invalid-links": "The selected tender, component, or supply order do not match.",
      "request-exists": "An open purchase request already exists for this component.",
      "tender-not-ready": "The tender must be in Pricing before a bid can be submitted.",
      "insufficient-quantity": "That manufacturer cannot cover the full requested quantity in one quote."
    };
    toast(messages[result.reason] || "This action could not be completed.");
    return false;
  }
  toast(successMessage);
  if (onSuccess) onSuccess(result.value);
  return true;
}

function statusCell(status, label = "") {
  return makeStatusBadge(status, label || tenderStatusLabels[status] || executionStatusLabels[status]);
}

function makeActions(actions) {
  const group = createElement("div", "table-actions");
  for (const action of actions) group.append(makeButton(action.label, action.onClick, action.style || "table-action", action.title || ""));
  return group;
}

function createTenderFields(tender = null) {
  return [
    { name: "name", label: "Tender name", required: true, value: tender?.name || "", placeholder: "Example: Network power equipment" },
    { name: "organization", label: "Public Sector Company", required: true, value: tender?.organization || "", placeholder: "Use a demo label; do not enter a real organization if not approved" },
    { name: "submissionDate", label: "Submission date", type: "date", required: true, value: tender?.submissionDate || "" },
    { name: "deadline", label: "Deadline", type: "date", required: true, value: tender?.deadline || "" },
    { name: "description", label: "Description", type: "textarea", required: true, value: tender?.description || "" },
    { name: "notes", label: "Notes", type: "textarea", value: tender?.notes || "" },
    { name: "attachments", label: "Attachments (demo only)", type: "file", multiple: true, help: "Only selected file names are kept in browser storage. Files are not uploaded." }
  ];
}

function showTenderForm({ tender, user, toast, navigate }) {
  const data = getWorkflowData();
  showFormDialog({
    title: tender ? `Edit ${tender.tenderNumber}` : "Add a new tender",
    description: "Sample records should use demo organization names. Add real tender information only when approved.",
    fields: createTenderFields(tender),
    submitLabel: tender ? "Save changes" : "Create tender",
    onSubmit(values) {
      const previousFiles = tender?.attachmentNames || [];
      const files = values.attachments.length ? [...previousFiles, ...values.attachments] : previousFiles;
      const fields = { ...values, attachmentNames: files };
      const result = tender ? updateTender(tender.id, fields, user.id) : createTender(fields, user.id);
      return showResult(result, toast, tender ? "Tender details saved." : "Tender created.", (savedTender) => {
        if (!tender) navigate("tender-details", { id: savedTender.id });
        else navigate("tender-details", { id: savedTender.id });
      });
    }
  });
}

function renderOverview(container, { data, user, navigate }) {
  const manager = user.roleId === "manager";
  const actions = [];
  if (manager) actions.push(makeButton("Add new tender", () => navigate("add-tender"), "button button-primary"));
  actions.push(makeButton("View all tenders", () => navigate("all-tenders")));
  addPageHeader(container, "Tenders overview", "Tender progress for the Public Sector Company supply workflow.", actions);

  const cardGrid = createElement("section", "workflow-card-grid");
  const cardData = [
    ["Total tenders", data.tenders.length, "Sample and user-created records"],
    ["Open for work", data.tenders.filter((item) => ["new", "under-review", "pricing"].includes(item.status)).length, "New, review, or pricing"],
    ["Submitted bids", data.submittedBids.length, "Recorded bids"],
    ["Awarded", data.tenders.filter((item) => item.status === "awarded").length, "Tender status only"],
    ["Supply orders", data.supplyOrders.length, "Tracked separately from tender status"],
    ["Closed supply", data.supplyOrders.filter((item) => item.status === "closed").length, "Supply order progress" ]
  ];
  for (const [label, value, detail] of cardData) {
    const card = createElement("article", "workflow-stat-card");
    card.append(createElement("span", "", label), createElement("strong", "", String(value)), createElement("p", "", detail));
    cardGrid.append(card);
  }
  container.append(cardGrid);

  const panel = makePanel("Recent tender records", "Tender state and post-award supply order progress are separate fields.");
  const rows = data.tenders.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((tender) => ({
    ...tender,
    searchText: `${tender.tenderNumber} ${tender.name} ${tender.organization}`
  }));
  const columns = [
    { key: "tenderNumber", label: "Tender", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.tenderNumber), createElement("small", "", row.name)); return cell; } },
    { key: "organization", label: "Organization" },
    { key: "status", label: "Tender status", render: (row) => statusCell(row.status) },
    { key: "executionStatus", label: "Supply order", render: (row) => statusCell(row.executionStatus) },
    { key: "deadline", label: "Deadline", sortValue: (row) => row.deadline, render: (row) => dateLabel(row.deadline) }
  ];
  if (manager) columns.push({ key: "actions", label: "", sortable: false, render: (row) => makeActions([{ label: "Open", onClick: () => navigate("tender-details", { id: row.id }) }]) });
  renderDataTable({ container: panel, rows, columns, pageSize: 5, searchPlaceholder: "Search tender number or name", filters: [{ label: "Filter by tender status", options: Object.keys(tenderStatusLabels), labelFor: (value) => tenderStatusLabels[value], match: (row, value) => row.status === value }] });
  container.append(panel);
}

function renderAllTenders(container, context) {
  const { data, user, navigate, toast } = context;
  addPageHeader(container, "All tenders", "Search, filter, and open tender records. Sample records are marked DEMO.", [makeButton("Add new tender", () => navigate("add-tender"), "button button-primary")]);
  const panel = makePanel("Tender register", "Tender status follows New → Under Review → Pricing → Submitted → Awarded / Rejected.");
  const rows = data.tenders.map((tender) => ({ ...tender, searchText: `${tender.tenderNumber} ${tender.name} ${tender.organization} ${tender.notes}` }));
  const columns = [
    { key: "tenderNumber", label: "Tender number", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.tenderNumber), createElement("small", "", row.name)); return cell; } },
    { key: "organization", label: "Organization" },
    { key: "submissionDate", label: "Submission", sortValue: (row) => row.submissionDate, render: (row) => dateLabel(row.submissionDate) },
    { key: "deadline", label: "Deadline", sortValue: (row) => row.deadline, render: (row) => dateLabel(row.deadline) },
    { key: "status", label: "Tender status", render: (row) => statusCell(row.status) },
    { key: "actions", label: "Actions", sortable: false, render: (row) => makeActions([
      { label: "Details", onClick: () => navigate("tender-details", { id: row.id }) },
      { label: "Edit", onClick: () => showTenderForm({ tender: row, user, toast, navigate }) }
    ]) }
  ];
  renderDataTable({ container: panel, rows, columns, pageSize: 7, searchPlaceholder: "Search number, name, organization, or notes", initialSort: "deadline", filters: [{ label: "Filter by tender status", options: Object.keys(tenderStatusLabels), labelFor: (value) => tenderStatusLabels[value], match: (row, value) => row.status === value }] });
  container.append(panel);
}

function renderAddTender(container, context) {
  addPageHeader(container, "Add new tender", "Create a tender record. Required components are added after saving.");
  const panel = makePanel("Tender information", "Attachments are filename-only in this frontend demonstration.");
  const formButton = makeButton("Create tender", () => showTenderForm({ tender: null, ...context }), "button button-primary");
  const prompt = createElement("div", "workflow-empty");
  prompt.append(createElement("strong", "", "Create a tender record"));
  prompt.append(createElement("span", "", "Enter its core details in the form. You can then add components and manage its workflow from Tender Details."));
  prompt.append(formButton);
  panel.append(prompt);
  container.append(panel);
  showTenderForm({ tender: null, ...context });
}

function showComponentForm({ tender, component, user, toast, onSaved }) {
  showFormDialog({
    title: component ? `Edit ${component.name}` : "Add required component",
    description: `Tender ${tender.tenderNumber} · Total estimated price is calculated from quantity × unit price.`,
    fields: [
      { name: "name", label: "Component name", required: true, value: component?.name || "", placeholder: "Example: Managed network switch" },
      { name: "modelSpec", label: "Model or specification", required: true, value: component?.modelSpec || "", placeholder: "Port count, power rating, or model" },
      { name: "requiredQuantity", label: "Required quantity", type: "number", min: "1", step: "1", required: true, value: component?.requiredQuantity ?? 1 },
      { name: "unit", label: "Unit", required: true, value: component?.unit || "unit", placeholder: "unit, pack, meter" },
      { name: "estimatedUnitPrice", label: "Estimated unit price (sample EGP)", type: "number", min: "0", step: "0.01", value: component?.estimatedUnitPrice ?? 0 },
      { name: "availability", label: "Availability", type: "select", value: component?.availability || "unknown", options: availabilityOptions },
      { name: "notes", label: "Notes", type: "textarea", value: component?.notes || "" }
    ],
    submitLabel: component ? "Save component" : "Add component",
    onSubmit(values) {
      if (Number(values.requiredQuantity) <= 0 || Number(values.estimatedUnitPrice || 0) < 0) {
        toast("Quantity must be above zero and estimated price cannot be negative.");
        return false;
      }
      const result = component
        ? updateTenderComponent(component.id, values, user.id)
        : addTenderComponent(tender.id, values, user.id);
      return showResult(result, toast, component ? "Component updated." : "Component added.", onSaved);
    }
  });
}

function showPurchaseRequestForm({ tender, component, data, user, toast, navigate }) {
  const supplyOrder = data.supplyOrders.find((item) => item.tenderId === tender.id);
  if (!supplyOrder) { toast("Record the received supply order first."); return; }
  const representatives = demoAccounts.filter((item) => item.roleId === "representative");
  const componentOptions = data.components.filter((item) => item.tenderId === tender.id).map((item) => ({ value: item.id, label: `${item.name} · ${item.modelSpec}` }));
  showFormDialog({
    title: "Create purchase request",
    description: `${tender.tenderNumber} · Linked supply order ${supplyOrder.supplyOrderNumber}`,
    fields: [
      { name: "componentId", label: "Required component", type: "select", required: true, value: component?.id || "", options: componentOptions },
      { name: "requestedQuantity", label: "Requested quantity", type: "number", min: "1", step: "1", required: true, value: component?.requiredQuantity || 1 },
      { name: "assignedRepresentativeId", label: "Assign sales representative", type: "select", required: true, value: representatives[0]?.id || "", options: representatives.map((item) => ({ value: item.id, label: item.fullName })) }
    ],
    submitLabel: "Create request",
    onSubmit(values) {
      const result = createPurchaseRequest({ ...values, tenderId: tender.id, supplyOrderId: supplyOrder.id }, user.id);
      return showResult(result, toast, "Purchase request created and assigned.", (request) => navigate("purchase-requests", { id: request.id }));
    }
  });
}

function renderTenderDetails(container, context) {
  const { data, params, user, navigate, toast } = context;
  const tender = getTender(data, params.get("id"));
  if (!tender) {
    addPageHeader(container, "Tender details", "The requested tender record was not found.", [makeButton("All tenders", () => navigate("all-tenders"))]);
    return;
  }

  const manager = user.roleId === "manager";
  const components = data.components.filter((item) => item.tenderId === tender.id);
  const supplyOrder = data.supplyOrders.find((item) => item.tenderId === tender.id);
  const detail = createElement("section", "detail-banner");
  const info = createElement("div");
  info.append(createElement("div", "eyebrow", tender.tenderNumber));
  info.append(createElement("h1", "", tender.name));
  info.append(createElement("p", "", tender.description || "No description supplied."));
  const meta = createElement("div", "detail-meta");
  meta.append(makeMeta("Organization", tender.organization));
  meta.append(makeMeta("Submission", dateLabel(tender.submissionDate)));
  meta.append(makeMeta("Deadline", dateLabel(tender.deadline)));
  info.append(meta);
  const actions = createElement("div", "detail-actions");

  if (manager) {
    actions.append(makeButton("Edit tender", () => showTenderForm({ tender, user, toast, navigate })));
    actions.append(makeButton("Add component", () => showComponentForm({ tender, user, toast, onSaved: () => navigate("tender-details", { id: tender.id }) }), "button button-primary"));
    if (["new", "under-review", "pricing"].includes(tender.status)) {
      const nextStatus = { new: "under-review", "under-review": "pricing", pricing: "submitted" }[tender.status];
      if (nextStatus !== "submitted") actions.append(makeButton(nextStatus === "pricing" ? "Start pricing" : "Move to review", () => confirmStatus(tender, nextStatus, user, toast, navigate)));
      if (tender.status === "pricing") actions.append(makeButton("Submit Bid", () => showSubmittedBidForm(tender, user, toast, navigate), "button button-primary"));
    }
    if (tender.status === "submitted") {
      actions.append(makeButton("Award tender", () => confirmStatus(tender, "awarded", user, toast, navigate), "button button-primary"));
      actions.append(makeButton("Reject tender", () => confirmStatus(tender, "rejected", user, toast, navigate), "button button-secondary"));
    }
    if (tender.status === "awarded" && !supplyOrder) actions.append(makeButton("Record supply order received", () => showSupplyOrderForm(tender, user, toast, navigate), "button button-primary"));
    if (supplyOrder?.status === "pending") actions.append(makeButton("Mark Delivered", () => changeOrderStatus(supplyOrder, "delivered", user, toast, navigate)));
    if (supplyOrder?.status === "delivered") actions.append(makeButton("Close supply order", () => changeOrderStatus(supplyOrder, "closed", user, toast, navigate)));
    if (tender.status === "awarded" && supplyOrder) actions.append(makeButton("Create purchase request", () => showPurchaseRequestForm({ tender, data, user, toast, navigate })));
  }
  detail.append(info, actions);
  container.append(detail);

  const stats = createElement("section", "detail-stats");
  stats.append(makeStat("Tender status", statusCell(tender.status, tenderStatusLabels[tender.status])));
  stats.append(makeStat("Supply order progress", statusCell(tender.executionStatus, executionStatusLabels[tender.executionStatus])));
  stats.append(makeStat("Required components", createElement("strong", "", String(components.length))));
  stats.append(makeStat("Attachments", createElement("strong", "", String(tender.attachmentNames?.length || 0))));
  container.append(stats);

  const componentPanel = makePanel("Required components", "Estimated totals use quantity × estimated unit price. Sample prices are illustrative EGP values.");
  const componentRows = components.map((component) => ({ ...component, total: component.requiredQuantity * component.estimatedUnitPrice, searchText: `${component.name} ${component.modelSpec} ${component.notes}` }));
  const componentColumns = [
    { key: "name", label: "Component", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.name), createElement("small", "", row.modelSpec)); return cell; } },
    { key: "requiredQuantity", label: "Quantity", sortValue: (row) => row.requiredQuantity, render: (row) => `${row.requiredQuantity} ${row.unit}` },
    { key: "estimatedUnitPrice", label: "Est. unit price", sortValue: (row) => row.estimatedUnitPrice, render: (row) => formatDemoMoney(row.estimatedUnitPrice) },
    { key: "total", label: "Est. total", sortValue: (row) => row.total, render: (row) => formatDemoMoney(row.total) },
    { key: "availability", label: "Availability", render: (row) => statusCell(row.availability, row.availability.replaceAll("-", " ")) },
    { key: "delivered", label: "Delivered (net of returns)", sortable: false, render: (row) => `${getNetDelivered(data, row.id, tender.id)} of ${row.requiredQuantity}` },
    { key: "inStock", label: "Available in stock", sortable: false, render: (row) => String(getInventoryItemForComponent(data, row.id)?.availableQuantity ?? 0) }
  ];
  if (manager) componentColumns.push({ key: "actions", label: "Actions", sortable: false, render: (row) => makeActions([
    { label: "Edit", onClick: () => showComponentForm({ tender, component: row, user, toast, onSaved: () => navigate("tender-details", { id: tender.id }) }) },
    { label: "Remove", title: "Components connected to purchase requests cannot be removed", onClick: () => showConfirmDialog(`Remove ${row.name} from this tender?`, () => {
      const result = removeTenderComponent(row.id, user.id);
      showResult(result, toast, "Component removed.", () => navigate("tender-details", { id: tender.id }));
    }, "Remove required component"), style: "table-action is-danger" }
  ]) });
  renderDataTable({ container: componentPanel, rows: componentRows, columns: componentColumns, pageSize: 6, searchPlaceholder: "Search component or specification", emptyTitle: "No components added", emptyText: manager ? "Use Add component to record the tender requirements." : "Components will appear when they are added." });
  container.append(componentPanel);

  const bidPanel = makePanel("Submitted Bids", "Submitted tender bids do not change the separate supply order progress.");
  const submitted = data.submittedBids.filter((item) => item.tenderId === tender.id);
  renderDataTable({ container: bidPanel, rows: submitted, columns: [
    { key: "bidNumber", label: "Bid number" }, { key: "submittedAt", label: "Submitted", render: (row) => dateLabel(row.submittedAt) },
    { key: "amount", label: "Submitted amount (demo)", sortValue: (row) => row.amount, render: (row) => formatDemoMoney(row.amount) },
    { key: "status", label: "Status", render: (row) => statusCell(row.status) }, { key: "notes", label: "Notes" }
  ], pageSize: 4, emptyTitle: "No submitted bids", emptyText: "Bid details will appear here after the General Manager submits a bid." });
  container.append(bidPanel);

  const filesPanel = makePanel("Attachments", "Frontend demonstration only. Selected file names are saved; file contents are not uploaded.");
  if (tender.attachmentNames?.length) {
    const list = createElement("ul", "attachment-list");
    for (const fileName of tender.attachmentNames) list.append(createElement("li", "", fileName));
    filesPanel.append(list);
  } else {
    filesPanel.append(createElement("div", "workflow-empty", "No attachment names recorded."));
  }
  if (tender.notes) filesPanel.append(createElement("p", "panel-subtitle", `Notes: ${tender.notes}`));
  container.append(filesPanel);
}

function makeMeta(label, value) {
  const item = createElement("span");
  item.append(createElement("strong", "", `${label}: `), document.createTextNode(value || "—"));
  return item;
}

function makeStat(label, value) {
  const item = createElement("div", "detail-stat");
  item.append(createElement("span", "", label));
  if (value instanceof Node) item.append(value);
  else item.append(createElement("strong", "", value));
  return item;
}

function confirmStatus(tender, nextStatus, user, toast, navigate) {
  const message = `Move ${tender.tenderNumber} from ${tenderStatusLabels[tender.status]} to ${tenderStatusLabels[nextStatus]}?`;
  showConfirmDialog(message, () => {
    const result = transitionTender(tender.id, nextStatus, user.id);
    showResult(result, toast, `Tender status updated to ${tenderStatusLabels[nextStatus]}.`, () => navigate("tender-details", { id: tender.id }));
  }, "Change tender status");
}

function showSubmittedBidForm(tender, user, toast, navigate) {
  showFormDialog({
    title: `Submit Bid for ${tender.tenderNumber}`,
    description: "This creates a demo bid record and moves the tender to Submitted.",
    fields: [
      { name: "amount", label: "Submitted bid amount (sample EGP)", type: "number", min: "0.01", step: "0.01", required: true, value: "" },
      { name: "submittedAt", label: "Submission date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", label: "Bid notes", type: "textarea", value: "" }
    ],
    submitLabel: "Submit Bid",
    onSubmit(values) {
      const result = submitTenderBid(tender.id, values, user.id);
      return showResult(result, toast, "Bid submitted and tender status updated.", () => navigate("tender-details", { id: tender.id }));
    }
  });
}

function showSupplyOrderForm(tender, user, toast, navigate) {
  showFormDialog({
    title: "Record received supply order",
    description: "This starts a separate post-award progress record. It does not change the tender status or inventory.",
    fields: [
      { name: "supplyOrderNumber", label: "Supply order number", required: true, value: "", placeholder: "Enter the supplied order reference" },
      { name: "receivedDate", label: "Date received", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", label: "Notes", type: "textarea", value: "" }
    ],
    submitLabel: "Record order",
    onSubmit(values) {
      const result = recordSupplyOrder(tender.id, values, user.id);
      return showResult(result, toast, "Supply order recorded. Tender and order statuses remain separate.", () => navigate("tender-details", { id: tender.id }));
    }
  });
}

function renderRequiredComponents(container, context) {
  const { data, user, params, navigate, toast } = context;
  const tenderId = params.get("tenderId") || "";
  const tender = tenderId ? getTender(data, tenderId) : null;
  const manager = user.roleId === "manager";
  const assignedComponentIds = user.roleId === "representative" ? new Set(data.purchaseRequests.filter((request) => request.assignedRepresentativeId === user.id).map((request) => request.componentId)) : null;
  const rows = data.components.filter((item) => (!tenderId || item.tenderId === tenderId) && (!assignedComponentIds || assignedComponentIds.has(item.id))).map((component) => {
    const parent = getTender(data, component.tenderId);
    return { ...component, tenderNumber: parent?.tenderNumber || "—", tenderName: parent?.name || "", total: component.estimatedUnitPrice * component.requiredQuantity, searchText: `${parent?.tenderNumber} ${parent?.name} ${component.name} ${component.modelSpec} ${component.notes}` };
  });
  const actions = [];
  if (manager && tender) actions.push(makeButton("Add component", () => showComponentForm({ tender, user, toast, onSaved: () => navigate("required-components", { tenderId }) }), "button button-primary"));
  if (manager && !tender) actions.push(makeButton("All tenders", () => navigate("all-tenders")));
  addPageHeader(container, "Required components", tender ? `${tender.tenderNumber} · ${tender.name}` : "Component requirements connected to their tender records.", actions);
  const panel = makePanel("Component register", manager ? "Add, edit, or remove components before purchase requests are created." : "Read-only component specifications for your assigned purchasing work.");
  const columns = [
    { key: "tenderNumber", label: "Tender", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.tenderNumber), createElement("small", "", row.tenderName)); return cell; } },
    { key: "name", label: "Component", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.name), createElement("small", "", row.modelSpec)); return cell; } },
    { key: "requiredQuantity", label: "Required qty", sortValue: (row) => row.requiredQuantity, render: (row) => `${row.requiredQuantity} ${row.unit}` },
    { key: "estimatedUnitPrice", label: "Est. unit (demo EGP)", sortValue: (row) => row.estimatedUnitPrice, render: (row) => formatDemoMoney(row.estimatedUnitPrice) },
    { key: "total", label: "Est. total", sortValue: (row) => row.total, render: (row) => formatDemoMoney(row.total) },
    { key: "availability", label: "Availability", render: (row) => statusCell(row.availability, row.availability.replaceAll("-", " ")) }
  ];
  if (manager) columns.push({ key: "actions", label: "Actions", sortable: false, render: (row) => {
    const rowTender = getTender(data, row.tenderId);
    return makeActions([
      { label: "Edit", onClick: () => showComponentForm({ tender: rowTender, component: row, user, toast, onSaved: () => navigate("required-components", tenderId ? { tenderId } : {}) }) },
      { label: "Remove", style: "table-action is-danger", onClick: () => showConfirmDialog(`Remove ${row.name}?`, () => {
        const result = removeTenderComponent(row.id, user.id);
        showResult(result, toast, "Component removed.", () => navigate("required-components", tenderId ? { tenderId } : {}));
      }, "Remove component") }
    ]);
  } });
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search tender, component, model, or notes", emptyTitle: "No component records", emptyText: "Add components from a tender details page." });
  container.append(panel);
}

function renderPriceComparison(container, context) {
  const { data, user, params, navigate, toast } = context;
  const manager = user.roleId === "manager";
  const requestId = params.get("requestId") || "";
  const requests = data.purchaseRequests.filter((request) => manager || request.assignedRepresentativeId === user.id);
  const availableRequestIds = new Set(requests.map((item) => item.id));
  const quotes = data.manufacturerPrices.filter((quote) => availableRequestIds.has(quote.purchaseRequestId));
  const lowestByRequest = new Map();
  for (const request of requests) {
    const availableQuotes = quotes.filter((item) => item.purchaseRequestId === request.id && item.status === "available");
    if (availableQuotes.length) lowestByRequest.set(request.id, Math.min(...availableQuotes.map((item) => item.unitPrice)));
  }
  const rows = quotes.map((quote) => {
    const request = getPurchaseRequest(data, quote.purchaseRequestId);
    const component = getComponent(data, quote.componentId);
    const supplier = data.suppliers.find((item) => item.id === quote.supplierId);
    const tender = request && getTender(data, request.tenderId);
    const assigned = !requestId || quote.purchaseRequestId === requestId;
    const lowest = quote.status === "available" && quote.unitPrice === lowestByRequest.get(quote.purchaseRequestId);
    return { ...quote, request, component, supplier, tender, rowClass: assigned && lowest ? "lowest-quote-row" : "", searchText: `${quote.priceNumber} ${supplier?.name} ${component?.name} ${component?.modelSpec} ${tender?.tenderNumber}` };
  });

  const recordPriceButton = user.roleId === "representative"
    ? makeButton("Contact Manufacturer / Record Price", () => showManufacturerPriceForm({ data, user, toast, navigate }), "button button-primary")
    : null;
  addPageHeader(container, "Price comparison", "Compare multiple quotes for the same required component. The General Manager makes the final manufacturer decision.", recordPriceButton ? [recordPriceButton] : []);
  const note = createElement("div", "dashboard-callout", "The lowest available unit price is highlighted for reference. No quote is automatically selected.");
  container.append(note);

  const panel = makePanel("Manufacturer price quotes", "Each quote remains connected to its purchase request, tender, component, manufacturer, and representative.");
  const columns = [
    { key: "bidNumber", label: "Price record", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.bidNumber), createElement("small", "", row.tender?.tenderNumber || "—")); return cell; } },
    { key: "supplier", label: "Manufacturer", sortValue: (row) => row.supplier?.name || "", render: (row) => row.supplier?.name || "—" },
    { key: "component", label: "Component", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.component?.name || "—"), createElement("small", "", row.component?.modelSpec || "")); return cell; } },
    { key: "quantity", label: "Quantity", sortValue: (row) => row.quantity, render: (row) => String(row.quantity) },
    { key: "unitPrice", label: "Unit price", sortValue: (row) => row.unitPrice, render: (row) => { const cell = createElement("span"); cell.append(document.createTextNode(formatDemoMoney(row.unitPrice))); if (row.rowClass) cell.append(createElement("span", "lowest-label", "Lowest available")); return cell; } },
    { key: "totalPrice", label: "Total price", sortValue: (row) => row.totalPrice, render: (row) => formatDemoMoney(row.totalPrice) },
    { key: "priceDate", label: "Quote date", sortValue: (row) => row.priceDate, render: (row) => dateLabel(row.priceDate) },
    { key: "status", label: "Status", render: (row) => makeStatusBadge(row.status) }
  ];
  if (manager) columns.push({ key: "actions", label: "Manager decision", sortable: false, render: (row) => row.status === "available" && row.request?.status === "pricing"
    ? makeActions([{ label: "Select this quote", onClick: () => showConfirmDialog(`Select ${row.supplier?.name}'s quote for ${row.component?.name}? This records your decision; it will not compare or select other quotes automatically.`, () => {
      const result = selectPriceQuote(row, user, toast, navigate);
      showResult(result, toast, "Price selected by the General Manager.", () => navigate("purchase-requests", { id: row.purchaseRequestId }));
    }, "Select manufacturer price") }])
    : createElement("span", "muted-small", row.status === "selected" ? "Manager selected" : "—") });
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search manufacturer, component, tender, or price record", initialSort: "unitPrice", filters: [
    { label: "Filter by price status", options: ["available", "selected"], match: (row, value) => row.status === value },
    { label: "Filter by purchase request", options: requests.map((item) => item.id), labelFor: (id) => requests.find((item) => item.id === id)?.requestNumber || id, match: (row, value) => row.purchaseRequestId === value }
  ] });
  container.append(panel);
}

function showManufacturerPriceForm({ data, user, toast, navigate }) {
  const assignedRequests = data.purchaseRequests.filter((item) => item.assignedRepresentativeId === user.id && ["assigned", "pricing"].includes(item.status));
  const suppliers = data.suppliers;
  if (!assignedRequests.length) { toast("There are no assigned purchase requests ready for manufacturer pricing."); return; }
  showFormDialog({
    title: "Record manufacturer price",
    description: "Enter an quote collected by the representative. It remains unselected until the General Manager makes a decision.",
    fields: [
      { name: "purchaseRequestId", label: "Assigned purchase request", type: "select", required: true, value: assignedRequests[0].id, options: assignedRequests.map((request) => {
        const component = getComponent(data, request.componentId);
        const tender = getTender(data, request.tenderId);
        return { value: request.id, label: `${request.requestNumber} · ${tender?.tenderNumber} · ${component?.name}` };
      }) },
      { name: "supplierId", label: "Manufacturer", type: "select", required: true, value: suppliers[0]?.id || "", options: suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name })) },
      { name: "quantity", label: "Quoteed quantity", type: "number", min: "1", step: "1", required: true, value: assignedRequests[0].requestedQuantity },
      { name: "unitPrice", label: "Unit price (sample EGP)", type: "number", min: "0.01", step: "0.01", required: true, value: "" },
      { name: "priceDate", label: "Quote date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", label: "Bid notes", type: "textarea", value: "" }
    ],
    submitLabel: "Save price record",
    onSubmit(values) {
      const request = getPurchaseRequest(data, values.purchaseRequestId);
      if (Number(values.quantity) <= 0 || Number(values.unitPrice) <= 0) { toast("Quantity and price must be above zero."); return false; }
      const result = recordManufacturerPrice(values.purchaseRequestId, values, user.id);
      return showResult(result, toast, "Manufacturer price recorded for General Manager comparison.", () => navigate("price-comparison", { requestId: request?.id }));
    }
  });
}

function selectPriceQuote(row, user, toast) {
  return selectManufacturerPrice(row.purchaseRequestId, row.id, user.id);
}

function renderSubmittedBids(container, context) {
  const { data, navigate } = context;
  addPageHeader(container, "Submitted Bids", "Bids submitted to the Public Sector Company. Sample amounts are demo values.");
  const panel = makePanel("Submitted Bids register", "Each submitted quote is linked to its tender record.");
  const rows = data.submittedBids.map((quote) => {
    const tender = getTender(data, quote.tenderId);
    return { ...quote, tender, searchText: `${quote.bidNumber} ${tender?.tenderNumber} ${tender?.name} ${quote.notes}` };
  });
  renderDataTable({ container: panel, rows, pageSize: 8, searchPlaceholder: "Search bid or tender", columns: [
    { key: "bidNumber", label: "Bid number", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.bidNumber), createElement("small", "", row.tender?.tenderNumber || "—")); return cell; } },
    { key: "tenderName", label: "Tender", sortValue: (row) => row.tender?.name || "", render: (row) => row.tender?.name || "—" },
    { key: "amount", label: "Submitted amount (demo EGP)", sortValue: (row) => row.amount, render: (row) => formatDemoMoney(row.amount) },
    { key: "submittedAt", label: "Submitted", sortValue: (row) => row.submittedAt, render: (row) => dateLabel(row.submittedAt) },
    { key: "status", label: "Bid status", render: (row) => statusCell(row.status, row.status) },
    { key: "actions", label: "Tender", sortable: false, render: (row) => row.tender ? makeActions([{ label: "Open tender", onClick: () => navigate("tender-details", { id: row.tenderId }) }]) : "—" }
  ] });
  container.append(panel);
}

function renderSupplyOrders(container, context) {
  const { data, user, toast, navigate } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, "Supply Orders", "Supply orders recorded after a tender is awarded. Progress stays separate from tender status.");
  const rows = data.supplyOrders.map((order) => {
    const tender = getTender(data, order.tenderId);
    return { ...order, tender, searchText: `${order.supplyOrderNumber} ${tender?.tenderNumber} ${tender?.name} ${order.notes}` };
  });
  const columns = [
    { key: "supplyOrderNumber", label: "Supply Order", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.supplyOrderNumber), createElement("small", "", row.tender?.tenderNumber || "—")); return cell; } },
    { key: "tenderName", label: "Tender", sortValue: (row) => row.tender?.name || "", render: (row) => row.tender?.name || "—" },
    { key: "receivedDate", label: "Received", sortValue: (row) => row.receivedDate, render: (row) => dateLabel(row.receivedDate) },
    { key: "status", label: "Supply order progress", render: (row) => statusCell(row.status, executionStatusLabels[row.status] || row.status) },
    { key: "actions", label: "Actions", sortable: false, render: (row) => makeActions([
      { label: manager ? "Tender" : "My requests", onClick: () => navigate(manager ? "tender-details" : "purchase-requests", manager ? { id: row.tenderId } : {}) },
      ...(manager && row.status === "pending" ? [{ label: "Mark Delivered", onClick: () => changeOrderStatus(row, "delivered", user, toast, navigate) }] : []),
      ...(manager && row.status === "delivered" ? [{ label: "Close", onClick: () => changeOrderStatus(row, "closed", user, toast, navigate) }] : [])
    ]) }
  ];
  const panel = makePanel("Supply orders", "A supply order can be completed after its linked requests have been handed over to the warehouse.");
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search order number or tender", filters: [{ label: "Filter by supply progress", options: ["pending", "delivered", "closed"], labelFor: (value) => executionStatusLabels[value], match: (row, value) => row.status === value }] });
  container.append(panel);
}

function changeOrderStatus(order, nextStatus, user, toast, navigate) {
  showConfirmDialog(`Change ${order.supplyOrderNumber} progress to ${executionStatusLabels[nextStatus]}?`, () => {
    const result = updateSupplyOrderStatus(order.id, nextStatus, user.id);
    showResult(result, toast, `Supply order progress changed to ${executionStatusLabels[nextStatus]}.`, () => navigate("supply-orders"));
  }, "Update supply order progress");
}


function showContactPscForm(container, context) {
  const { data, user, toast, navigate } = context;
  showFormDialog({
    title: "Contact with the Public Sector Company",
    description: "Record written or electronic contact with the Public Sector Company.",
    fields: [
      { name: "tenderId", label: "Related tender", type: "select", placeholder: "General contact", options: data.tenders.map((t) => ({ value: t.id, label: `${t.tenderNumber} · ${t.name}` })) },
      { name: "channel", label: "Contact channel", type: "select", required: true, value: "electronic", options: [{ value: "written", label: "Written" }, { value: "electronic", label: "Electronic" }] },
      { name: "contactDate", label: "Date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", wide: true, label: "Notes", type: "textarea", required: true }
    ],
    submitLabel: "Record contact",
    onSubmit(values) {
      const result = recordPscContact(values, user.id);
      return showResult(result, toast, "Contact with the Public Sector Company recorded.", () => navigate("contact-psc"));
    }
  });
}

function renderContactPsc(container, context) {
  const { data } = context;
  addPageHeader(container, "Contact with the Public Sector Company", "Written and electronic communications with the Public Sector Company.", [
    makeButton("Record contact", () => showContactPscForm(container, context), "button button-primary")
  ]);
  const panel = makePanel("Contact register", "All recorded written and electronic contacts with the Public Sector Company.");
  const rows = (data.pscContacts || []).map((entry) => ({
    ...entry,
    tenderNumber: getTender(data, entry.tenderId)?.tenderNumber || "General",
    channelLabel: entry.channel === "written" ? "Written" : "Electronic"
  }));
  renderDataTable({
    container: panel, rows, pageSize: 8, searchPlaceholder: "Search tender or notes",
    columns: [
      { key: "contactDate", label: "Date", render: (row) => dateLabel(row.contactDate) },
      { key: "channelLabel", label: "Channel" },
      { key: "tenderNumber", label: "Tender" },
      { key: "notes", label: "Notes" }
    ],
    emptyTitle: "No contacts recorded", emptyText: "Record written or electronic contact with the Public Sector Company."
  });
  container.append(panel);
}

function showSubmitOnBehalfForm(container, context) {
  const { data, user, toast, navigate } = context;
  if (!data.tenders.length) { toast("Create a tender first."); return; }
  showFormDialog({
    title: "Submit on behalf of the company",
    description: "Record formal submission on behalf of the company for a tender.",
    fields: [
      { name: "tenderId", label: "Tender", type: "select", required: true, value: data.tenders[0].id, options: data.tenders.map((t) => ({ value: t.id, label: `${t.tenderNumber} · ${t.name}` })) },
      { name: "submittedDate", label: "Submission date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", wide: true, label: "Notes", type: "textarea", required: true }
    ],
    submitLabel: "Record submission",
    onSubmit(values) {
      const result = recordCompanySubmission(values, user.id);
      return showResult(result, toast, "Submission on behalf of the company recorded.", () => navigate("submit-on-behalf"));
    }
  });
}

function renderSubmitOnBehalf(container, context) {
  const { data } = context;
  addPageHeader(container, "Submit on Behalf of the Company", "Submissions made by the General Manager on behalf of the company.", [
    makeButton("Record submission", () => showSubmitOnBehalfForm(container, context), "button button-primary")
  ]);
  const panel = makePanel("Company submissions", "Formal submissions recorded on behalf of the company.");
  const rows = (data.companySubmissions || []).map((entry) => ({
    ...entry,
    tenderNumber: getTender(data, entry.tenderId)?.tenderNumber || "—"
  }));
  renderDataTable({
    container: panel, rows, pageSize: 8, searchPlaceholder: "Search tender or notes",
    columns: [
      { key: "submittedDate", label: "Date", render: (row) => dateLabel(row.submittedDate) },
      { key: "tenderNumber", label: "Tender" },
      { key: "notes", label: "Notes" }
    ],
    emptyTitle: "No submissions recorded", emptyText: "Record a submission on behalf of the company."
  });
  container.append(panel);
}

const tenderPageIds = new Set(["contact-psc", "submit-on-behalf", "tenders-overview", "all-tenders", "add-tender", "tender-details", "required-components", "price-comparison", "submitted-bids", "supply-orders", "tenders"]);

function renderTenderPage(context) {
  const { container, pageId } = context;
  container.replaceChildren();
  const data = getWorkflowData();
  const pageContext = { ...context, data };

  if (pageId === "tenders-overview" || pageId === "tenders") renderOverview(container, pageContext);
  else if (pageId === "all-tenders") renderAllTenders(container, pageContext);
  else if (pageId === "add-tender") renderAddTender(container, pageContext);
  else if (pageId === "tender-details") renderTenderDetails(container, pageContext);
  else if (pageId === "required-components") renderRequiredComponents(container, pageContext);
  else if (pageId === "price-comparison") renderPriceComparison(container, pageContext);
  else if (pageId === "submitted-bids") renderSubmittedBids(container, pageContext);
  else if (pageId === "contact-psc") renderContactPsc(container, pageContext);
  else if (pageId === "submit-on-behalf") renderSubmitOnBehalf(container, pageContext);
  else if (pageId === "supply-orders") renderSupplyOrders(container, pageContext);
}

Object.assign(window.ESTS, { tenderPageIds, renderTenderPage });
})();
