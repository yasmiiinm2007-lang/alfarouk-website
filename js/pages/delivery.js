// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { deliveryStatusLabels, penaltyStatusLabels, shipmentStatusLabels } = window.ESTS;
const { assignRepresentative, cancelDelivery, confirmDelivery, createDeliveryOrder, excuseWasOnTime, getDelivery, getDeliveryData, getDeliverySummary, getDocument, getRepresentativeName, getRepresentatives, getStage, isOverdue, markReturnCollected, openStatuses, receiveGoods, recordDelay, recordPenalty, resumeDelivery, saveDocument, saveShipment, setRepresentativeStatus, startTransit } = window.ESTS;
const { getDeliveryOptions } = window.ESTS;
const { uninvoicedQuantity } = window.ESTS;
const { createId, localToday } = window.ESTS;
const { createElement, showConfirmDialog, showFormDialog } = window.ESTS;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel, makeStatusBadge, renderDataTable } = window.ESTS;
const { renderDocumentPage } = window.ESTS;

const errorMessages = {
  "manager-only": "Only the General Manager can do this.", "not-yours": "This delivery is assigned to another representative.",
  "wrong-status": "This action is not allowed at the current delivery status.", "duplicate": "This record already exists.",
  "not-deliverable": "It needs an awarded tender with a supply order, and available stock.",
  "invalid-quantity": "Check the quantities: whole numbers, not more than the order quantity.",
  "invalid-expected-date": "The expected delivery date cannot be in the past.",
  "invalid-date": "Check the date: not in the future and not before dispatch.",
  "representative-unavailable": "Choose an available representative.",
  "documents-missing": "Prepare the delivery permit and the supply order first.",
  "goods-not-received": "The representative must receive the goods first.",
  "required-fields": "Complete all required fields.", "return-reason-required": "Enter why the units were returned.",
  "delay-required": "Record the delay first.", "invalid-penalty": "Enter an amount only when the penalty is imposed, and above zero.",
  "storage-unavailable": "Browser storage could not save this change."
};

/* ---------- small helpers ---------- */

// Shows the result. Returning false keeps a form open so the user can correct it.
function report(context, result, success) {
  if (!result.ok) {
    context.toast(errorMessages[result.reason] || "The action could not be completed.");
    return false;
  }
  context.toast(success);
  renderDeliveryPage(context);
  return true;
}

function statusBadge(status) {
  return makeStatusBadge(status, deliveryStatusLabels[status]);
}

function twoLines(first, second) {
  const cell = createElement("span");
  cell.append(createElement("strong", "", first), createElement("small", "", second));
  return cell;
}

function actionGroup(buttons) {
  const group = createElement("div", "table-actions");
  for (const [label, onClick] of buttons) group.append(makeButton(label, onClick, "table-action"));
  return group;
}

// Representatives only ever see their own orders.
function visibleDeliveries(data, user) {
  return data.deliveryOrders.filter((delivery) => user.roleId !== "representative" || delivery.representativeId === user.id);
}

/* ---------- forms ---------- */

function showCreateForm(context) {
  const { data, user } = context;
  const choices = getDeliveryOptions(data);
  if (!choices.length) { context.toast("Nothing is ready: it needs available stock and an awarded tender with a supply order."); return; }
  const operationKey = createId("delivery-attempt");
  showFormDialog({
    title: "Confirm goods are ready",
    description: "Creates a delivery order and reserves the stock. Stock is deducted only when the recipient confirms receipt.",
    fields: [
      { name: "choice", wide: true, label: "Tender component", type: "select", required: true, value: "0", options: choices.map((choice, index) => ({
        value: String(index), label: `${choice.tender.tenderNumber} · ${choice.item.name} · up to ${choice.maxQuantity} ${choice.item.unit}` })) },
      { name: "quantity", label: "Quantity", type: "number", min: "1", step: "1", required: true, value: 1 },
      { name: "expectedDate", label: "Expected delivery date", type: "date", required: true, value: localToday() }
    ],
    submitLabel: "Create delivery order",
    onSubmit(values) {
      const choice = choices[Number(values.choice)];
      const result = createDeliveryOrder({ ...values, itemId: choice.item.id, componentId: choice.component.id, operationKey }, user.id);
      return report(context, result, "Delivery order created and stock reserved.");
    }
  });
}

function showAssignForm(context, delivery) {
  const available = getRepresentatives(context.data).filter((entry) => entry.status === "available");
  if (!available.length) { context.toast("No representative is available."); return; }
  showFormDialog({
    title: `Assign ${delivery.deliveryNumber}`,
    fields: [{ name: "representativeId", wide: true, label: "Sales representative", type: "select", required: true, value: delivery.representativeId || available[0].id, options: available.map((entry) => ({ value: entry.id, label: entry.name })) }],
    submitLabel: "Assign",
    onSubmit: (values) => report(context, assignRepresentative(delivery.id, values.representativeId, context.user.id), "Representative assigned.")
  });
}

function showDocumentForm(context, delivery, type) {
  const existing = getDocument(context.data, delivery.id, type);
  const title = type === "permit" ? "Delivery permit" : "Supply order";
  showFormDialog({
    title: `${title} · ${delivery.deliveryNumber}`,
    description: "Internal system template. It is not an official legal document.",
    fields: [
      { name: "documentDate", label: "Document date", type: "date", required: true, value: existing?.documentDate || localToday() },
      { name: "notes", wide: true, label: "Notes", type: "textarea", value: existing?.notes || "" }
    ],
    submitLabel: "Save document",
    onSubmit: (values) => report(context, saveDocument(delivery.id, type, values, context.user.id), `${title} saved.`)
  });
}

function showConfirmationForm(context, delivery) {
  showFormDialog({
    title: `Delivery confirmation · ${delivery.deliveryNumber}`,
    description: `Order quantity: ${delivery.quantity}. Accepted plus returned may be less for a partial delivery. Stock is deducted when you save.`,
    fields: [
      { name: "acceptedQuantity", label: "Accepted quantity", type: "number", min: "0", step: "1", required: true, value: delivery.quantity },
      { name: "returnedQuantity", label: "Returned at handover", type: "number", min: "0", step: "1", required: true, value: 0 },
      { name: "recipientName", label: "Recipient name", required: true },
      { name: "actualDate", label: "Actual delivery date", type: "date", required: true, value: localToday() },
      { name: "proofReference", label: "Proof of delivery reference", required: true, placeholder: "Example: DEMO-POD-001" },
      { name: "attachmentNames", label: "Proof file (name only)", type: "file" },
      { name: "returnReason", label: "Return reason (if any)", type: "textarea" },
      { name: "notes", label: "Notes", type: "textarea" }
    ],
    submitLabel: "Confirm receipt",
    onSubmit: (values) => report(context, confirmDelivery(delivery.id, values, context.user.id), "Receipt confirmed and stock updated.")
  });
}

function showCancelForm(context, delivery) {
  showFormDialog({
    title: `Cancel ${delivery.deliveryNumber}`,
    description: "The reserved stock becomes available again. A cancelled order cannot be reopened.",
    fields: [{ name: "reason", wide: true, label: "Cancellation reason", type: "textarea", required: true }],
    submitLabel: "Cancel this delivery",
    onSubmit: (values) => report(context, cancelDelivery(delivery.id, values.reason, context.user.id), "Delivery cancelled and stock released.")
  });
}

function showDelayForm(context, delivery) {
  showFormDialog({
    title: `Delay · ${delivery.deliveryNumber}`,
    description: `Official delivery date: ${dateLabel(delivery.expectedDate)}. An excuse counts as on time only if submitted before that date.`,
    fields: [
      { name: "reason", wide: true, label: "Delay reason", type: "textarea", required: true, value: delivery.delay?.reason || "" },
      { name: "notificationDate", label: "Organization notified on", type: "date", value: delivery.delay?.notificationDate || "" },
      { name: "excuseDate", label: "Excuse submitted on", type: "date", value: delivery.delay?.excuseDate || "" }
    ],
    submitLabel: "Save delay",
    onSubmit: (values) => report(context, recordDelay(delivery.id, values, context.user.id), "Delay recorded.")
  });
}

function showPenaltyForm(context, delivery) {
  showFormDialog({
    title: `Penalty · ${delivery.deliveryNumber}`,
    description: "Type the amount from the organization's notice. The system does not calculate penalties.",
    fields: [
      { name: "penaltyStatus", label: "Penalty status", type: "select", required: true, value: delivery.delay.penaltyStatus, options: Object.entries(penaltyStatusLabels).map(([value, label]) => ({ value, label })) },
      { name: "penaltyAmount", label: "Amount (EGP, only if imposed)", type: "number", min: "0.01", step: "0.01", value: delivery.delay.penaltyAmount || "" }
    ],
    submitLabel: "Save penalty",
    onSubmit: (values) => report(context, recordPenalty(delivery.id, values, context.user.id), "Penalty status saved.")
  });
}

// The buttons allowed for this order and this user, as [label, function] pairs.
function deliveryActions(context, delivery) {
  const { user, data, navigate } = context;
  const manager = user.roleId === "manager";
  const worker = manager || delivery.representativeId === user.id;
  const stage = getStage(delivery);
  const buttons = [];
  if (manager && ["ready", "assigned"].includes(delivery.status)) {
    buttons.push([delivery.status === "ready" ? "Assign" : "Reassign", () => showAssignForm(context, delivery)]);
    buttons.push(["Permit", () => showDocumentForm(context, delivery, "permit")]);
    buttons.push(["Supply order", () => showDocumentForm(context, delivery, "supply-order")]);
  }
  if (worker && delivery.status === "assigned" && !delivery.goodsReceivedAt) {
    buttons.push(["Receive goods", () => showConfirmDialog(`Confirm ${delivery.quantity} unit(s) were handed to the representative?`, () => report(context, receiveGoods(delivery.id, user.id), "Goods received by the representative."))]);
  }
  if (worker && delivery.status === "assigned" && delivery.goodsReceivedAt) {
    buttons.push(["Start transit", () => report(context, startTransit(delivery.id, user.id), "Delivery is in transit.")]);
  }
  if (worker && stage === "in-transit" && openStatuses.includes(delivery.status)) buttons.push(["Confirm receipt", () => showConfirmationForm(context, delivery)]);
  if (worker && delivery.status === "delayed") buttons.push(["Resume", () => report(context, resumeDelivery(delivery.id, user.id), "Delivery resumed.")]);
  if (worker && delivery.status !== "cancelled") buttons.push(["Delay", () => showDelayForm(context, delivery)]);
  if (manager && delivery.delay) buttons.push(["Penalty", () => showPenaltyForm(context, delivery)]);
  if (manager && openStatuses.includes(delivery.status)) buttons.push(["Cancel", () => showCancelForm(context, delivery)]);
  if (data.deliveryDocuments.some((entry) => entry.deliveryOrderId === delivery.id)) buttons.push(["Documents", () => navigate("shipment-details", { id: delivery.id })]);
  return buttons;
}

/* ---------- shared delivery table ---------- */

function deliveryTable(context, panel, deliveries, extra = {}) {
  const { data, navigate } = context;
  const rows = deliveries.map((delivery) => {
    const { item, tender } = getDeliverySummary(data, delivery);
    const representative = getRepresentativeName(delivery.representativeId);
    return { ...delivery, item, tender, representative, searchText: `${delivery.deliveryNumber} ${item?.name} ${tender?.tenderNumber} ${delivery.organization} ${representative}` };
  });
  renderDataTable({
    container: panel, rows, pageSize: 8, initialSort: "deliveryNumber", initialDirection: -1,
    searchPlaceholder: "Search order, product, tender, or representative",
    filters: [{ label: "All statuses", options: Object.keys(deliveryStatusLabels), labelFor: (value) => deliveryStatusLabels[value], match: (row, value) => row.status === value }],
    emptyTitle: "No deliveries", emptyText: extra.emptyText || "Delivery orders will appear here.",
    columns: [
      { key: "deliveryNumber", label: "Order", render: (row) => twoLines(row.deliveryNumber, row.tender?.tenderNumber || "—") },
      { key: "item", label: "Product", sortable: false, render: (row) => twoLines(row.item?.name || "—", `${row.quantity} ${row.item?.unit || "unit"}`) },
      { key: "representative", label: "Representative" },
      { key: "expectedDate", label: "Expected", render: (row) => twoLines(dateLabel(row.expectedDate), isOverdue(row) ? "Overdue" : "") },
      { key: "status", label: "Status", render: (row) => statusBadge(row.status) },
      { key: "actions", label: "Actions", sortable: false, render: (row) => {
        const delivery = getDelivery(data, row.id);
        const buttons = [["Details", () => navigate("shipment-details", { id: row.id })]];
        if (!extra.readOnly) buttons.push(...deliveryActions(context, delivery).filter(([label]) => label !== "Documents"));
        return actionGroup(buttons);
      } }
    ]
  });
}

function listPage(context, { title, subtitle, deliveries, actions = [], emptyText, readOnly }) {
  addPageHeader(context.container, title, subtitle, actions);
  const panel = makePanel(title);
  deliveryTable(context, panel, deliveries, { emptyText, readOnly });
  context.container.append(panel);
}

/* ---------- pages ---------- */

function renderDashboard(context) {
  const { container, data, user, navigate } = context;
  const orders = visibleDeliveries(data, user);
  const count = (test) => orders.filter(test).length;
  addPageHeader(container, "Delivery dashboard", "Live counts from delivery orders and returns.", user.roleId === "manager" ? [makeButton("Delivery orders", () => navigate("delivery-orders"), "button button-primary")] : []);
  const cards = [
    ["Ready / assigned", count((d) => ["ready", "assigned"].includes(d.status))],
    ["In transit", count((d) => d.status === "in-transit")],
    ["Delayed or overdue", count((d) => d.status === "delayed" || isOverdue(d))],
    ["Delivered", count((d) => d.status === "delivered")],
    ["Partial / returned", count((d) => ["partially-delivered", "returned"].includes(d.status))],
    ["Returns to collect", data.inventoryReturns.filter((r) => r.status === "awaiting-receipt" && !r.collectedAt).length]
  ];
  const grid = createElement("section", "workflow-card-grid");
  for (const [label, value] of cards) {
    const card = createElement("article", "workflow-stat-card");
    card.append(createElement("span", "", label), createElement("strong", "", String(value)));
    grid.append(card);
  }
  container.append(grid);
  const panel = makePanel("Open deliveries");
  deliveryTable(context, panel, orders.filter((d) => openStatuses.includes(d.status)), { readOnly: user.roleId !== "manager" });
  container.append(panel);
}

function renderRepresentatives(context) {
  const { container, data, user, navigate } = context;
  addPageHeader(container, "Representatives", "Sample records. No real employee information is stored.");
  const rows = getRepresentatives(data).map((representative) => {
    const orders = data.deliveryOrders.filter((delivery) => delivery.representativeId === representative.id);
    return {
      ...representative, assigned: orders.length, current: orders.filter((d) => openStatuses.includes(d.status)).length,
      finished: orders.filter((d) => ["delivered", "partially-delivered", "returned"].includes(d.status)).length,
      returns: data.inventoryReturns.filter((record) => orders.some((d) => d.id === record.deliveryOrderId)).length
    };
  });
  const panel = makePanel("Representative register");
  renderDataTable({ container: panel, rows, columns: [
    { key: "id", label: "Representative ID" }, { key: "name", label: "Name" }, { key: "assigned", label: "Assigned orders" },
    { key: "current", label: "Current assignments" }, { key: "finished", label: "Delivery history" }, { key: "returns", label: "Return records" },
    { key: "status", label: "Status", render: (row) => makeStatusBadge(row.status) },
    { key: "actions", label: "Actions", sortable: false, render: (row) => actionGroup([
      ["Assignments", () => navigate("assignments", { representative: row.id })],
      [row.status === "available" ? "Mark unavailable" : "Mark available", () => report(context, setRepresentativeStatus(row.id, row.status === "available" ? "unavailable" : "available", user.id), "Representative status updated.")]
    ]) }
  ] });
  container.append(panel);
}

function renderAssignments(context) {
  const { data, user, params } = context;
  const only = params.get("representative");
  const deliveries = visibleDeliveries(data, user).filter((d) => openStatuses.includes(d.status) && (!only || d.representativeId === only));
  listPage(context, { title: user.roleId === "manager" ? "Assignments" : "Assigned orders", subtitle: only ? `Open orders of ${getRepresentativeName(only)}.` : "Open orders and who is responsible for them.", deliveries, emptyText: "No open assignments." });
}

function renderDocuments(context, type, title) {
  const { container, data, user, navigate } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, title, "Internal system templates, not official legal documents. Prepare them while an order is Ready or Assigned.");
  const rows = data.deliveryOrders.filter((delivery) => delivery.status !== "cancelled").map((delivery) => {
    const record = getDocument(data, delivery.id, type);
    return { ...delivery, record, searchText: `${delivery.deliveryNumber} ${record?.number || ""} ${delivery.organization}` };
  });
  const panel = makePanel(title);
  renderDataTable({ container: panel, rows, initialSort: "deliveryNumber", initialDirection: -1, columns: [
    { key: "deliveryNumber", label: "Delivery order" }, { key: "organization", label: "Organization" },
    { key: "record", label: "Document number", sortable: false, render: (row) => row.record?.number || "Not prepared" },
    { key: "status", label: "Delivery status", render: (row) => statusBadge(row.status) },
    { key: "actions", label: "Actions", sortable: false, render: (row) => {
      const buttons = [];
      if (manager && ["ready", "assigned"].includes(row.status)) buttons.push([row.record ? "Edit" : "Prepare", () => showDocumentForm(context, getDelivery(data, row.id), type)]);
      if (row.record) buttons.push(["View / print", () => navigate("delivery-document", { id: row.id, type })]);
      return actionGroup(buttons);
    } }
  ], emptyTitle: "No delivery orders", emptyText: "Create a delivery order first." });
  container.append(panel);
}

function renderReturnsCollection(context) {
  const { container, data, user, navigate } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, "Returns collection", "Collect returned goods here. The warehouse then receives and inspects them in Returns Management.",
    [makeButton("Returns management", () => navigate("returns-management"), "button button-primary")]);
  const rows = data.inventoryReturns.map((record) => ({ ...record, delivery: getDelivery(data, record.deliveryOrderId) }))
    .filter((record) => manager || record.delivery?.representativeId === user.id)
    .map((record) => ({ ...record, searchText: `${record.returnNumber} ${record.delivery?.deliveryNumber} ${record.reason}` }));
  const panel = makePanel("Return records");
  renderDataTable({ container: panel, rows, initialSort: "returnNumber", initialDirection: -1, columns: [
    { key: "returnNumber", label: "Return", render: (row) => twoLines(row.returnNumber, row.delivery?.deliveryNumber || "—") },
    { key: "quantity", label: "Quantity" }, { key: "reason", label: "Reason" },
    { key: "collectedAt", label: "Collection", render: (row) => row.collectedAt ? "Collected" : row.status === "awaiting-receipt" ? "Waiting" : "Received by warehouse" },
    { key: "actions", label: "Actions", sortable: false, render: (row) => {
      const buttons = [["Print record", () => navigate("delivery-document", { id: row.deliveryOrderId, type: "return", returnId: row.id })]];
      if (row.status === "awaiting-receipt" && !row.collectedAt) buttons.unshift(["Mark collected", () => report(context, markReturnCollected(row.id, user.id), "Return marked as collected.")]);
      return actionGroup(buttons);
    } }
  ], emptyTitle: "No returns", emptyText: "Returns appear after a confirmation or from Returns Management." });
  container.append(panel);
}

function showShipmentForm(context, shipment) {
  const options = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));
  showFormDialog({
    title: shipment ? `Update ${shipment.reference}` : "Track Shipment",
    fields: [
      { name: "reference", label: "Shipment reference", required: true, value: shipment?.reference || "" },
      { name: "deliveryOrderId", label: "Related delivery order", type: "select", placeholder: "Not linked", value: shipment?.deliveryOrderId || "", options: context.data.deliveryOrders.map((d) => ({ value: d.id, label: d.deliveryNumber })) },
      { name: "shipmentStatus", label: "Shipment status", type: "select", required: true, value: shipment?.shipmentStatus || "preparing", options: options(shipmentStatusLabels) },
      { name: "description", wide: true, label: "Description", value: shipment?.description || "" }
    ],
    submitLabel: "Save shipment",
    onSubmit: (values) => report(context, saveShipment(shipment?.id || "", values, context.user.id), "Shipment saved.")
  });
}

function renderTrackShipment(context) {
  const { container, data } = context;
  addPageHeader(container, "Track Shipment", "Track shipment status for deliveries and incoming supplies.",
    [makeButton("Add shipment", () => showShipmentForm(context), "button button-primary")]);
  const rows = data.externalShipments.map((entry) => ({ ...entry, searchText: `${entry.reference} ${entry.description}` }));
  const panel = makePanel("Shipments");
  renderDataTable({ container: panel, rows, columns: [
    { key: "reference", label: "Reference", render: (row) => twoLines(row.reference, row.description) },
    { key: "deliveryOrderId", label: "Delivery order", render: (row) => getDelivery(data, row.deliveryOrderId)?.deliveryNumber || "—" },
    { key: "shipmentStatus", label: "Shipment status", render: (row) => shipmentStatusLabels[row.shipmentStatus] },
    { key: "managerId", label: "Responsible", render: () => "General Manager" },
    { key: "actions", label: "Actions", sortable: false, render: (row) => actionGroup([["Update", () => showShipmentForm(context, row)]]) }
  ], emptyTitle: "No shipments", emptyText: "Add a shipment to track its status." });
  container.append(panel);
}

function showCollectPaymentInvoicesForm(context) {
  const { data, user } = context;
  showFormDialog({
    title: "Collect Payment and Invoices",
    description: "Record payment and Accepted or Returned invoices collected from the Public Sector Company.",
    fields: [
      { name: "tenderId", label: "Tender", type: "select", placeholder: "Select tender", options: data.tenders.map((t) => ({ value: t.id, label: `${t.tenderNumber} · ${t.name}` })) },
      { name: "paymentMethod", label: "Payment method", type: "select", required: true, value: "cash", options: [{ value: "cash", label: "Cash" }, { value: "check", label: "Check" }, { value: "bank-transfer", label: "Bank Transfer" }] },
      { name: "paymentAmount", label: "Payment amount (EGP)", type: "number", min: "0", step: "0.01", required: true, value: "0" },
      { name: "invoiceType", label: "Invoice type", type: "select", required: true, value: "accepted", options: [{ value: "accepted", label: "Accepted" }, { value: "returned", label: "Returned" }] },
      { name: "invoiceReference", label: "Invoice reference", required: true },
      { name: "collectionDate", label: "Date", type: "date", required: true, value: localToday() },
      { name: "notes", wide: true, label: "Notes", type: "textarea" }
    ],
    submitLabel: "Save collection",
    onSubmit: (values) => report(context, window.ESTS.recordPscCollection(values, user.id), "Payment and invoice collection recorded.")
  });
}

function renderCollectPaymentInvoices(context) {
  const { container, data } = context;
  addPageHeader(container, "Collect Payment and Invoices", "Record Cash, Check, or Bank Transfer payments and Accepted or Returned invoices from the Public Sector Company.", [
    makeButton("Record collection", () => showCollectPaymentInvoicesForm(context), "button button-primary")
  ]);
  const rows = (data.pscCollections || []).map((entry) => ({
    ...entry,
    tenderNumber: data.tenders.find((t) => t.id === entry.tenderId)?.tenderNumber || "—",
    methodLabel: { cash: "Cash", check: "Check", "bank-transfer": "Bank Transfer" }[entry.paymentMethod] || entry.paymentMethod,
    invoiceLabel: entry.invoiceType === "returned" ? "Returned" : "Accepted"
  }));
  const panel = makePanel("Collected Payments & Invoices");
  renderDataTable({
    container: panel, rows, pageSize: 8, searchPlaceholder: "Search invoice or tender",
    columns: [
      { key: "collectionDate", label: "Date", render: (row) => dateLabel(row.collectionDate) },
      { key: "tenderNumber", label: "Tender" },
      { key: "methodLabel", label: "Payment method" },
      { key: "paymentAmount", label: "Amount", render: (row) => formatDemoMoney(row.paymentAmount) },
      { key: "invoiceLabel", label: "Invoice status" },
      { key: "invoiceReference", label: "Invoice reference" },
      { key: "notes", label: "Notes" }
    ],
    emptyTitle: "No collections recorded", emptyText: "Record payments and invoices collected from the Public Sector Company."
  });
  container.append(panel);
}

function detailList(pairs) {
  const list = createElement("dl", "delivery-facts");
  for (const [label, value] of pairs) list.append(createElement("dt", "", label), createElement("dd", "", String(value)));
  return list;
}

function renderDetails(context) {
  const { container, data, user, params, navigate } = context;
  const delivery = getDelivery(data, params.get("id"));
  if (!delivery || (user.roleId === "representative" && delivery.representativeId !== user.id)) {
    addPageHeader(container, "Shipment details", "Delivery order not found or not assigned to you.");
    return;
  }
  const { item, tender, component, supplyOrder, netAccepted, tenderNetDelivered } = getDeliverySummary(data, delivery);
  const actions = deliveryActions(context, delivery).filter(([label]) => label !== "Documents")
    .map(([label, onClick]) => makeButton(label, onClick));
  addPageHeader(container, delivery.deliveryNumber, delivery.organization, actions);

  const summary = makePanel("Shipment");
  summary.append(statusBadge(delivery.status), detailList([
    ["Product", `${item?.name} · ${delivery.quantity} ${item?.unit}`],
    ["Tender", `${tender?.tenderNumber} · ${tenderNetDelivered} of ${component?.requiredQuantity} delivered`],
    ["Supply order received", supplyOrder?.supplyOrderNumber || "—"],
    ["Representative", getRepresentativeName(delivery.representativeId)],
    ["Expected date", dateLabel(delivery.expectedDate)],
    ["Actual date", dateLabel(delivery.actualDate)],
    ["Accepted (after returns)", netAccepted],
    ["Awaiting sales invoice", uninvoicedQuantity(data, delivery)]
  ]));
  container.append(summary);

  if (delivery.delay) {
    const panel = makePanel("Delay and penalty");
    panel.append(detailList([
      ["Reason", delivery.delay.reason],
      ["Organization notified on", dateLabel(delivery.delay.notificationDate)],
      ["Excuse submitted on", dateLabel(delivery.delay.excuseDate)],
      ["Excuse before official date", delivery.delay.excuseDate ? (excuseWasOnTime(delivery) ? "Yes" : "No") : "No excuse submitted"],
      ["Penalty status", penaltyStatusLabels[delivery.delay.penaltyStatus]],
      ["Penalty amount", delivery.delay.penaltyAmount ? formatDemoMoney(delivery.delay.penaltyAmount) : "Not entered"]
    ]));
    container.append(panel);
  }

  const documents = makePanel("Documents");
  const links = createElement("div", "workflow-link-grid");
  for (const record of data.deliveryDocuments.filter((entry) => entry.deliveryOrderId === delivery.id)) {
    links.append(makeButton(`View ${record.number}`, () => navigate("delivery-document", { id: delivery.id, type: record.type })));
  }
  if (!links.children.length) links.append(createElement("p", "panel-subtitle", "No documents prepared yet."));
  documents.append(links);
  container.append(documents);

  const timeline = makePanel("Status history");
  const list = createElement("ol", "delivery-timeline");
  for (const entry of delivery.history || []) {
    const line = createElement("li");
    line.append(statusBadge(entry.status), createElement("span", "", entry.note), createElement("small", "", new Date(entry.at).toLocaleString("en-GB")));
    list.append(line);
  }
  timeline.append(list);
  container.append(timeline);
}

const deliveryPageIds = new Set(["delivery", "delivery-orders", "representatives", "assignments", "assigned-orders", "shipment-details", "delivery-permits", "delivery-supply-orders", "delivery-confirmation", "returns-collection", "track-shipment", "collect-payment-invoices", "delivery-history", "delivery-document"]);

function renderDeliveryPage(context) {
  const page = { ...context, data: getDeliveryData() };
  const { container, pageId, data, user } = page;
  const mine = visibleDeliveries(data, user);
  container.replaceChildren();

  if (pageId === "delivery") renderDashboard(page);
  else if (pageId === "delivery-orders") listPage(page, { title: "Delivery orders", subtitle: "Ready → Assigned → In Transit → Delivered.", deliveries: mine, actions: user.roleId === "manager" ? [makeButton("Goods ready: new order", () => showCreateForm(page), "button button-primary")] : [] });
  else if (pageId === "representatives") renderRepresentatives(page);
  else if (pageId === "assignments" || pageId === "assigned-orders") renderAssignments(page);
  else if (pageId === "shipment-details") renderDetails(page);
  else if (pageId === "delivery-permits") renderDocuments(page, "permit", "Delivery permits");
  else if (pageId === "delivery-supply-orders") renderDocuments(page, "supply-order", "Supply orders");
  else if (pageId === "delivery-confirmation") listPage(page, { title: "Delivery confirmation", subtitle: "Orders on the way, waiting for the recipient to confirm.", deliveries: mine.filter((d) => getStage(d) === "in-transit"), emptyText: "Nothing is in transit." });
  else if (pageId === "returns-collection") renderReturnsCollection(page);
  else if (pageId === "track-shipment") renderTrackShipment(page);
  else if (pageId === "collect-payment-invoices") renderCollectPaymentInvoices(page);
  else if (pageId === "delivery-history") listPage(page, { title: "Delivery history", subtitle: "Confirmed and cancelled orders.", deliveries: mine.filter((d) => !openStatuses.includes(d.status)), readOnly: user.roleId !== "manager", emptyText: "No finished deliveries yet." });
  else if (pageId === "delivery-document") renderDocumentPage(page);
}

Object.assign(window.ESTS, { deliveryPageIds, renderDeliveryPage });
})();
