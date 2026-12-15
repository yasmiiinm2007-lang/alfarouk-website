// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};
const { getInventoryData, getInventoryItemForComponent, getNetDelivered } = window.ERP;
const { demoAccounts } = window.ERP;
const { addTenderComponent, createPurchaseRequest, createTender, getComponent, getPurchaseRequest, getTender, getWorkflowData, recordPurchaseOrder, removeTenderComponent, selectSupplierOffer, submitTenderOffer, transitionTender, updateTender, updateTenderComponent, updatePurchaseOrderStatus } = window.ERP;
const { createElement, showConfirmDialog, showFormDialog } = window.ERP;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel, makeStatusBadge, renderDataTable } = window.ERP;

const tenderStatusLabels = {
  new: "New", "under-review": "Under review", pricing: "Pricing", submitted: "Submitted", awarded: "Awarded", rejected: "Rejected"
};
const executionStatusLabels = {
  "not-started": "Not started", "purchase-order-received": "Purchase order received", "in-progress": "In progress", completed: "Completed"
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
      "order-exists": "A purchase order is already linked to this tender.",
      "invalid-transition": "That status change is not allowed in the current workflow.",
      "handover-incomplete": "The order can be completed after all purchase requests are handed over.",
      "invalid-links": "The selected tender, component, or purchase order do not match.",
      "request-exists": "An open purchase request already exists for this component.",
      "tender-not-ready": "The tender must be in Pricing before an offer can be submitted.",
      "insufficient-quantity": "That supplier cannot cover the full requested quantity in one offer."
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
    { name: "organization", label: "Public-sector organization", required: true, value: tender?.organization || "", placeholder: "Use a demo label; do not enter a real organization if not approved" },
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
  addPageHeader(container, "Tenders overview", "Tender and practice progress for the public-sector supply workflow.", actions);

  const cardGrid = createElement("section", "workflow-card-grid");
  const cardData = [
    ["Total tenders", data.tenders.length, "Sample and user-created records"],
    ["Open for work", data.tenders.filter((item) => ["new", "under-review", "pricing"].includes(item.status)).length, "New, review, or pricing"],
    ["Submitted offers", data.submittedOffers.length, "Recorded offers"],
    ["Awarded", data.tenders.filter((item) => item.status === "awarded").length, "Tender status only"],
    ["Purchase orders", data.purchaseOrders.length, "Tracked separately from tender status"],
    ["Completed supply", data.purchaseOrders.filter((item) => item.status === "completed").length, "Purchase order progress" ]
  ];
  for (const [label, value, detail] of cardData) {
    const card = createElement("article", "workflow-stat-card");
    card.append(createElement("span", "", label), createElement("strong", "", String(value)), createElement("p", "", detail));
    cardGrid.append(card);
  }
  container.append(cardGrid);

  const panel = makePanel("Recent tender records", "Tender state and post-award purchase order progress are separate fields.");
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
  addPageHeader(container, "Add new tender", "Create a tender or practice record. Required components are added after saving.");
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
  const purchaseOrder = data.purchaseOrders.find((item) => item.tenderId === tender.id);
  if (!purchaseOrder) { toast("Record the received supply order first."); return; }
  const representatives = demoAccounts.filter((item) => item.roleId === "representative");
  const componentOptions = data.components.filter((item) => item.tenderId === tender.id).map((item) => ({ value: item.id, label: `${item.name} · ${item.modelSpec}` }));
  showFormDialog({
    title: "Create purchase request",
    description: `${tender.tenderNumber} · Linked supply order ${purchaseOrder.purchaseOrderNumber}`,
    fields: [
      { name: "componentId", label: "Required component", type: "select", required: true, value: component?.id || "", options: componentOptions },
      { name: "requestedQuantity", label: "Requested quantity", type: "number", min: "1", step: "1", required: true, value: component?.requiredQuantity || 1 },
      { name: "assignedRepresentativeId", label: "Assign sales representative", type: "select", required: true, value: representatives[0]?.id || "", options: representatives.map((item) => ({ value: item.id, label: item.fullName })) }
    ],
    submitLabel: "Create request",
    onSubmit(values) {
      const result = createPurchaseRequest({ ...values, tenderId: tender.id, purchaseOrderId: purchaseOrder.id }, user.id);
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
  const purchaseOrder = data.purchaseOrders.find((item) => item.tenderId === tender.id);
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
      if (tender.status === "pricing") actions.append(makeButton("Submit offer", () => showSubmittedOfferForm(tender, user, toast, navigate), "button button-primary"));
    }
    if (tender.status === "submitted") {
      actions.append(makeButton("Award tender", () => confirmStatus(tender, "awarded", user, toast, navigate), "button button-primary"));
      actions.append(makeButton("Reject tender", () => confirmStatus(tender, "rejected", user, toast, navigate), "button button-secondary"));
    }
    if (tender.status === "awarded" && !purchaseOrder) actions.append(makeButton("Record supply order received", () => showPurchaseOrderForm(tender, user, toast, navigate), "button button-primary"));
    if (purchaseOrder?.status === "purchase-order-received") actions.append(makeButton("Start procurement", () => changeOrderStatus(purchaseOrder, "in-progress", user, toast, navigate)));
    if (purchaseOrder?.status === "in-progress") actions.append(makeButton("Complete supply order", () => changeOrderStatus(purchaseOrder, "completed", user, toast, navigate)));
    if (tender.status === "awarded" && purchaseOrder) actions.append(makeButton("Create purchase request", () => showPurchaseRequestForm({ tender, data, user, toast, navigate })));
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

  const offerPanel = makePanel("Submitted offers", "Submitted tender offers do not change the separate purchase order progress.");
  const submitted = data.submittedOffers.filter((item) => item.tenderId === tender.id);
  renderDataTable({ container: offerPanel, rows: submitted, columns: [
    { key: "offerNumber", label: "Offer number" }, { key: "submittedAt", label: "Submitted", render: (row) => dateLabel(row.submittedAt) },
    { key: "amount", label: "Submitted amount (demo)", sortValue: (row) => row.amount, render: (row) => formatDemoMoney(row.amount) },
    { key: "status", label: "Status", render: (row) => statusCell(row.status) }, { key: "notes", label: "Notes" }
  ], pageSize: 4, emptyTitle: "No submitted offers", emptyText: "Offer details will appear here after the manager submits an offer." });
  container.append(offerPanel);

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

function showSubmittedOfferForm(tender, user, toast, navigate) {
  showFormDialog({
    title: `Submit offer for ${tender.tenderNumber}`,
    description: "This creates a demo offer record and moves the tender to Submitted.",
    fields: [
      { name: "amount", label: "Submitted offer amount (sample EGP)", type: "number", min: "0.01", step: "0.01", required: true, value: "" },
      { name: "submittedAt", label: "Submission date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", label: "Offer notes", type: "textarea", value: "" }
    ],
    submitLabel: "Submit offer",
    onSubmit(values) {
      const result = submitTenderOffer(tender.id, values, user.id);
      return showResult(result, toast, "Offer submitted and tender status updated.", () => navigate("tender-details", { id: tender.id }));
    }
  });
}

function showPurchaseOrderForm(tender, user, toast, navigate) {
  showFormDialog({
    title: "Record received supply order",
    description: "This starts a separate post-award progress record. It does not change the tender status or inventory.",
    fields: [
      { name: "purchaseOrderNumber", label: "Supply order number", required: true, value: "", placeholder: "Enter the supplied order reference" },
      { name: "receivedDate", label: "Date received", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", label: "Notes", type: "textarea", value: "" }
    ],
    submitLabel: "Record order",
    onSubmit(values) {
      const result = recordPurchaseOrder(tender.id, values, user.id);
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
  const offers = data.supplierOffers.filter((offer) => availableRequestIds.has(offer.purchaseRequestId));
  const lowestByRequest = new Map();
  for (const request of requests) {
    const availableOffers = offers.filter((item) => item.purchaseRequestId === request.id && item.status === "available");
    if (availableOffers.length) lowestByRequest.set(request.id, Math.min(...availableOffers.map((item) => item.unitPrice)));
  }
  const rows = offers.map((offer) => {
    const request = getPurchaseRequest(data, offer.purchaseRequestId);
    const component = getComponent(data, offer.componentId);
    const supplier = data.suppliers.find((item) => item.id === offer.supplierId);
    const tender = request && getTender(data, request.tenderId);
    const assigned = !requestId || offer.purchaseRequestId === requestId;
    const lowest = offer.status === "available" && offer.unitPrice === lowestByRequest.get(offer.purchaseRequestId);
    return { ...offer, request, component, supplier, tender, rowClass: assigned && lowest ? "lowest-offer-row" : "", searchText: `${offer.offerNumber} ${supplier?.name} ${component?.name} ${component?.modelSpec} ${tender?.tenderNumber}` };
  });

  const recordOfferButton = user.roleId === "representative"
    ? makeButton("Record a factory price", () => showSupplierOfferForm({ data, user, toast, navigate }), "button button-primary")
    : null;
  addPageHeader(container, "Price comparison", "Compare multiple offers for the same required component. The manager makes the final supplier decision.", recordOfferButton ? [recordOfferButton] : []);
  const note = createElement("div", "dashboard-callout", "The lowest available unit price is highlighted for reference. No offer is automatically selected.");
  container.append(note);

  const panel = makePanel("Supplier offers", "Each offer remains connected to its purchase request, tender, component, supplier, and representative.");
  const columns = [
    { key: "offerNumber", label: "Price record", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.offerNumber), createElement("small", "", row.tender?.tenderNumber || "—")); return cell; } },
    { key: "supplier", label: "Supplier / factory", sortValue: (row) => row.supplier?.name || "", render: (row) => row.supplier?.name || "—" },
    { key: "component", label: "Component", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.component?.name || "—"), createElement("small", "", row.component?.modelSpec || "")); return cell; } },
    { key: "quantity", label: "Quantity", sortValue: (row) => row.quantity, render: (row) => String(row.quantity) },
    { key: "unitPrice", label: "Unit price", sortValue: (row) => row.unitPrice, render: (row) => { const cell = createElement("span"); cell.append(document.createTextNode(formatDemoMoney(row.unitPrice))); if (row.rowClass) cell.append(createElement("span", "lowest-label", "Lowest available")); return cell; } },
    { key: "totalPrice", label: "Total price", sortValue: (row) => row.totalPrice, render: (row) => formatDemoMoney(row.totalPrice) },
    { key: "offerDate", label: "Offer date", sortValue: (row) => row.offerDate, render: (row) => dateLabel(row.offerDate) },
    { key: "status", label: "Status", render: (row) => makeStatusBadge(row.status) }
  ];
  if (manager) columns.push({ key: "actions", label: "Manager decision", sortable: false, render: (row) => row.status === "available" && row.request?.status === "pricing"
    ? makeActions([{ label: "Select this offer", onClick: () => showConfirmDialog(`Select ${row.supplier?.name}'s offer for ${row.component?.name}? This records your decision; it will not compare or select other offers automatically.`, () => {
      const result = selectPriceOffer(row, user, toast, navigate);
      showResult(result, toast, "Offer selected by the manager.", () => navigate("purchase-requests", { id: row.purchaseRequestId }));
    }, "Select supplier offer") }])
    : createElement("span", "muted-small", row.status === "selected" ? "Manager selected" : "—") });
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search supplier, component, tender, or price record", initialSort: "unitPrice", filters: [
    { label: "Filter by offer status", options: ["available", "selected"], match: (row, value) => row.status === value },
    { label: "Filter by purchase request", options: requests.map((item) => item.id), labelFor: (id) => requests.find((item) => item.id === id)?.requestNumber || id, match: (row, value) => row.purchaseRequestId === value }
  ] });
  container.append(panel);
}

function showSupplierOfferForm({ data, user, toast, navigate }) {
  const assignedRequests = data.purchaseRequests.filter((item) => item.assignedRepresentativeId === user.id && ["assigned", "pricing"].includes(item.status));
  const suppliers = data.suppliers;
  if (!assignedRequests.length) { toast("There are no assigned purchase requests ready for supplier pricing."); return; }
  showFormDialog({
    title: "Record supplier price",
    description: "Enter an offer collected by the representative. It remains unselected until the manager makes a decision.",
    fields: [
      { name: "purchaseRequestId", label: "Assigned purchase request", type: "select", required: true, value: assignedRequests[0].id, options: assignedRequests.map((request) => {
        const component = getComponent(data, request.componentId);
        const tender = getTender(data, request.tenderId);
        return { value: request.id, label: `${request.requestNumber} · ${tender?.tenderNumber} · ${component?.name}` };
      }) },
      { name: "supplierId", label: "Supplier / factory", type: "select", required: true, value: suppliers[0]?.id || "", options: suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name })) },
      { name: "quantity", label: "Offered quantity", type: "number", min: "1", step: "1", required: true, value: assignedRequests[0].requestedQuantity },
      { name: "unitPrice", label: "Unit price (sample EGP)", type: "number", min: "0.01", step: "0.01", required: true, value: "" },
      { name: "offerDate", label: "Offer date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", label: "Offer notes", type: "textarea", value: "" }
    ],
    submitLabel: "Save price record",
    onSubmit(values) {
      const request = getPurchaseRequest(data, values.purchaseRequestId);
      if (Number(values.quantity) <= 0 || Number(values.unitPrice) <= 0) { toast("Quantity and price must be above zero."); return false; }
      const result = recordSupplierOffer(values.purchaseRequestId, values, user.id);
      return showResult(result, toast, "Supplier price recorded for manager comparison.", () => navigate("price-comparison", { requestId: request?.id }));
    }
  });
}

function selectPriceOffer(row, user, toast) {
  return selectSupplierOffer(row.purchaseRequestId, row.id, user.id);
}

function renderSubmittedOffers(container, context) {
  const { data, navigate } = context;
  addPageHeader(container, "Submitted offers", "Offers submitted to public-sector organizations. Sample amounts are demo values.");
  const panel = makePanel("Offer register", "Each submitted offer is linked to its tender record.");
  const rows = data.submittedOffers.map((offer) => {
    const tender = getTender(data, offer.tenderId);
    return { ...offer, tender, searchText: `${offer.offerNumber} ${tender?.tenderNumber} ${tender?.name} ${offer.notes}` };
  });
  renderDataTable({ container: panel, rows, pageSize: 8, searchPlaceholder: "Search offer or tender", columns: [
    { key: "offerNumber", label: "Offer number", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.offerNumber), createElement("small", "", row.tender?.tenderNumber || "—")); return cell; } },
    { key: "tenderName", label: "Tender", sortValue: (row) => row.tender?.name || "", render: (row) => row.tender?.name || "—" },
    { key: "amount", label: "Submitted amount (demo EGP)", sortValue: (row) => row.amount, render: (row) => formatDemoMoney(row.amount) },
    { key: "submittedAt", label: "Submitted", sortValue: (row) => row.submittedAt, render: (row) => dateLabel(row.submittedAt) },
    { key: "status", label: "Offer status", render: (row) => statusCell(row.status, row.status) },
    { key: "actions", label: "Tender", sortable: false, render: (row) => row.tender ? makeActions([{ label: "Open tender", onClick: () => navigate("tender-details", { id: row.tenderId }) }]) : "—" }
  ] });
  container.append(panel);
}

function renderPurchaseOrders(container, context) {
  const { data, user, toast, navigate } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, "Purchase orders", "Supply orders recorded after a tender is awarded. Progress stays separate from tender status.");
  const rows = data.purchaseOrders.map((order) => {
    const tender = getTender(data, order.tenderId);
    return { ...order, tender, searchText: `${order.purchaseOrderNumber} ${tender?.tenderNumber} ${tender?.name} ${order.notes}` };
  });
  const columns = [
    { key: "purchaseOrderNumber", label: "Purchase order", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.purchaseOrderNumber), createElement("small", "", row.tender?.tenderNumber || "—")); return cell; } },
    { key: "tenderName", label: "Tender", sortValue: (row) => row.tender?.name || "", render: (row) => row.tender?.name || "—" },
    { key: "receivedDate", label: "Received", sortValue: (row) => row.receivedDate, render: (row) => dateLabel(row.receivedDate) },
    { key: "status", label: "Supply order progress", render: (row) => statusCell(row.status, executionStatusLabels[row.status] || row.status) },
    { key: "actions", label: "Actions", sortable: false, render: (row) => makeActions([
      { label: manager ? "Tender" : "My requests", onClick: () => navigate(manager ? "tender-details" : "purchase-requests", manager ? { id: row.tenderId } : {}) },
      ...(manager && row.status === "purchase-order-received" ? [{ label: "Start", onClick: () => changeOrderStatus(row, "in-progress", user, toast, navigate) }] : []),
      ...(manager && row.status === "in-progress" ? [{ label: "Complete", onClick: () => changeOrderStatus(row, "completed", user, toast, navigate) }] : [])
    ]) }
  ];
  const panel = makePanel("Supply orders", "A purchase order can be completed after its linked requests have been handed over to the warehouse.");
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search order number or tender", filters: [{ label: "Filter by supply progress", options: ["purchase-order-received", "in-progress", "completed"], labelFor: (value) => executionStatusLabels[value], match: (row, value) => row.status === value }] });
  container.append(panel);
}

function changeOrderStatus(order, nextStatus, user, toast, navigate) {
  showConfirmDialog(`Change ${order.purchaseOrderNumber} progress to ${executionStatusLabels[nextStatus]}?`, () => {
    const result = updatePurchaseOrderStatus(order.id, nextStatus, user.id);
    showResult(result, toast, `Supply order progress changed to ${executionStatusLabels[nextStatus]}.`, () => navigate("purchase-orders"));
  }, "Update supply order progress");
}

const tenderPageIds = new Set(["tenders-overview", "all-tenders", "add-tender", "tender-details", "required-components", "price-comparison", "submitted-offers", "purchase-orders", "tenders"]);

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
  else if (pageId === "submitted-offers") renderSubmittedOffers(container, pageContext);
  else if (pageId === "purchase-orders") renderPurchaseOrders(container, pageContext);
}

Object.assign(window.ERP, { tenderPageIds, renderTenderPage });
})();
