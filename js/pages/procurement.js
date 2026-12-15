// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};
const { demoAccounts } = window.ERP;
const { addSupplier, createPurchaseRequest, getComponent, getPurchaseRequest, getTender, getWorkflowData, handOverPurchase, markInvoiceReceived, recordPurchase, updatePurchaseRequestAssignment, updateSupplier } = window.ERP;
const { createElement, showConfirmDialog, showFormDialog } = window.ERP;
const { addPageHeader, dateLabel, formatDemoMoney, makeButton, makePanel, makeStatusBadge, renderDataTable } = window.ERP;

const repAccounts = demoAccounts.filter((item) => item.roleId === "representative");
const supplierTypes = [{ value: "supplier", label: "Supplier" }, { value: "factory", label: "Factory" }];
const requestStatusLabels = { assigned: "Assigned", pricing: "Pricing", "offer-selected": "Offer selected", purchased: "Purchased", "handed-over": "Handed over" };

function resultToast(result, toast, success, done) {
  if (!result.ok) {
    const messages = {
      "storage-unavailable": "Browser storage could not save this change.",
      "invalid-links": "The tender, component, and purchase order must belong together.",
      "tender-not-awarded": "The tender must be awarded before procurement starts.",
      "request-exists": "An open purchase request already exists for this component.",
      "supplier-exists": "That demo supplier name is already in the directory.",
      "request-already-purchased": "The assignment cannot change after a purchase is recorded.",
      "offer-not-selected": "The manager must select an offer before purchase recording.",
      "invoice-exists": "That invoice number is already in the demo records.",
      "purchase-not-ready": "This purchase is not ready for warehouse handover."
    };
    toast(messages[result.reason] || "This action could not be completed.");
    return false;
  }
  toast(success);
  done?.(result.value);
  return true;
}

function statusBadge(value) {
  return makeStatusBadge(value, requestStatusLabels[value] || value.replaceAll("-", " "));
}

function actionGroup(buttons) {
  const group = createElement("div", "table-actions");
  for (const button of buttons) {
    const el = makeButton(button.label, button.onClick, button.style || "table-action", button.title || "");
    group.append(el);
  }
  return group;
}

function showRequestForm({ data, user, toast, navigate }) {
  const awardedTenders = data.tenders.filter((item) => item.status === "awarded");
  if (!awardedTenders.length) { toast("Award a demo tender and record its supply order first."); return; }
  const eligible = awardedTenders.map((tender) => ({ tender, components: data.components.filter((item) => item.tenderId === tender.id), order: data.purchaseOrders.find((item) => item.tenderId === tender.id) })).find((entry) => entry.components.length && entry.order);
  if (!eligible) { toast("The awarded tender needs components and a received supply order first."); return; }
  const { tender, components, order } = eligible;
  showFormDialog({
    title: `Create purchase request · ${tender.tenderNumber}`,
    description: "This creates a shared record for the representative and manager. To request components for another tender, open that tender's details.",
    fields: [
      { name: "componentId", label: "Required component", type: "select", required: true, value: components[0].id, options: components.map((item) => ({ value: item.id, label: `${item.name} · ${item.modelSpec}` })) },
      { name: "requestedQuantity", label: "Requested quantity", type: "number", min: "1", step: "1", required: true, value: components[0].requiredQuantity },
      { name: "assignedRepresentativeId", label: "Assign representative", type: "select", required: true, value: repAccounts[0]?.id || "", options: repAccounts.map((rep) => ({ value: rep.id, label: rep.fullName })) }
    ],
    submitLabel: "Create request",
    onSubmit(values) {
      if (Number(values.requestedQuantity) < 1) { toast("Requested quantity must be above zero."); return false; }
      return resultToast(createPurchaseRequest({ ...values, tenderId: tender.id, purchaseOrderId: order.id }, user.id), toast, "Purchase request created and assigned.", (request) => navigate("purchase-requests", { id: request.id }));
    }
  });
}

function showAssignmentForm(request, data, user, toast, navigate) {
  if (["purchased", "handed-over"].includes(request.status)) { toast("This request already has a recorded purchase."); return; }
  showFormDialog({
    title: `Update ${request.requestNumber}`,
    description: "Update the assigned representative and requested quantity.",
    fields: [
      { name: "assignedRepresentativeId", label: "Sales representative", type: "select", required: true, value: request.assignedRepresentativeId, options: repAccounts.map((rep) => ({ value: rep.id, label: rep.fullName })) },
      { name: "requestedQuantity", label: "Requested quantity", type: "number", min: "1", step: "1", required: true, value: request.requestedQuantity }
    ],
    submitLabel: "Save assignment",
    onSubmit(values) {
      return resultToast(updatePurchaseRequestAssignment(request.id, values.assignedRepresentativeId, values.requestedQuantity, user.id), toast, "Request assignment updated.", () => navigate("purchase-requests", { id: request.id }));
    }
  });
}

function renderProcurementHome(container, { data, navigate }) {
  const actions = [makeButton("Purchase requests", () => navigate("purchase-requests"), "button button-primary"), makeButton("Supplier price records", () => navigate("supplier-prices")), makeButton("Suppliers / factories", () => navigate("suppliers"))];
  addPageHeader(container, "Procurement", "Shared purchasing records connected to tenders, required components, representatives, and accounting.", actions);
  const cards = createElement("section", "workflow-card-grid");
  const values = [["Open requests", data.purchaseRequests.filter((r) => !["handed-over"].includes(r.status)).length], ["Price records", data.supplierOffers.length], ["Supply orders", data.purchaseOrders.length], ["Purchase invoices", data.purchaseInvoices.length]];
  for (const [title, value] of values) { const card = createElement("article", "workflow-stat-card"); card.append(createElement("span", "", title), createElement("strong", "", String(value)), createElement("p", "", "Fictional demo records")); cards.append(card); }
  container.append(cards);
  const links = makePanel("Procurement workflow", "Manager creates and assigns a request → representative records supplier prices → manager selects an offer → representative records purchase and invoice → warehouse handover → accounting receives invoice details.");
  const linkGrid = createElement("div", "workflow-link-grid");
  for (const [label, page] of [["Purchase requests", "purchase-requests"], ["Suppliers / factories", "suppliers"], ["Supplier price records", "supplier-prices"], ["Purchase orders", "purchase-orders"], ["Purchase invoices", "purchase-invoices"], ["Procurement history", "procurement-history"]]) linkGrid.append(makeButton(label, () => navigate(page)));
  links.append(linkGrid);
  container.append(links);
}

function renderPurchaseRequests(container, context) {
  const { data, user, toast, navigate, params } = context;
  const manager = user.roleId === "manager";
  const rows = data.purchaseRequests.filter((request) => manager || request.assignedRepresentativeId === user.id).map((request) => {
    const tender = getTender(data, request.tenderId);
    const component = getComponent(data, request.componentId);
    const order = data.purchaseOrders.find((item) => item.id === request.purchaseOrderId);
    const rep = repAccounts.find((item) => item.id === request.assignedRepresentativeId);
    return { ...request, tender, component, order, rep, searchText: `${request.requestNumber} ${tender?.tenderNumber} ${component?.name} ${rep?.fullName} ${request.status}` };
  });
  const pageActions = manager ? [makeButton("Create purchase request", () => showRequestForm({ data, user, toast, navigate }), "button button-primary")] : [makeButton("Record supplier price", () => navigate("price-comparison"), "button button-primary")];
  addPageHeader(container, manager ? "Purchase requests" : "My purchase requests", manager ? "Assign and track component procurement requests." : "Requests assigned to your representative account.", pageActions);
  const selectedId = params.get("id");
  const panel = makePanel("Request register", "Each request is linked to its tender, component, supply order, and assigned representative.");
  const columns = [
    { key: "requestNumber", label: "Request", render: (row) => { const el = createElement("span"); el.append(createElement("strong", "", row.requestNumber), createElement("small", "", row.tender?.tenderNumber || "—")); return el; } },
    { key: "component", label: "Component", render: (row) => row.component ? `${row.component.name} · ${row.component.modelSpec}` : "—" },
    { key: "requestedQuantity", label: "Quantity", sortValue: (row) => row.requestedQuantity, render: (row) => `${row.requestedQuantity} ${row.component?.unit || "unit"}` },
    { key: "order", label: "Supply order", render: (row) => row.order?.purchaseOrderNumber || "—" },
    { key: "rep", label: "Representative", render: (row) => row.rep?.fullName || "—" },
    { key: "status", label: "Status", render: (row) => statusBadge(row.status) },
    { key: "actions", label: "Actions", sortable: false, render: (row) => {
      const buttons = [];
      if (manager && !["purchased", "handed-over"].includes(row.status)) buttons.push({ label: "Assign / edit", onClick: () => showAssignmentForm(row, data, user, toast, navigate) });
      if (!manager && ["assigned", "pricing"].includes(row.status)) buttons.push({ label: "Get prices", onClick: () => navigate("price-comparison", { requestId: row.id }) });
      if (!manager && row.status === "offer-selected") buttons.push({ label: "Record purchase", onClick: () => showPurchaseForm(row, data, user, toast, navigate) });
      if (!manager && row.status === "purchased") buttons.push({ label: "Warehouse handover", onClick: () => showConfirmDialog(`Record warehouse handover for ${row.requestNumber}? This demonstration does not update stock.`, () => resultToast(handOverPurchase(row.purchaseId, user.id), toast, "Warehouse handover recorded. Inventory has not been changed.", () => navigate("purchase-requests", { id: row.id })), "Confirm warehouse handover") });
      if (manager) buttons.push({ label: "Tender", onClick: () => navigate("tender-details", { id: row.tenderId }) });
      buttons.unshift({ label: "Details", onClick: () => navigate("purchase-request-details", { id: row.id }) });
      return actionGroup(buttons.length ? buttons : [{ label: "View", onClick: () => navigate("price-comparison", { requestId: row.id }) }]);
    } }
  ];
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search request, tender, component, or representative", initialSort: "requestNumber", filters: [{ label: "Filter by request status", options: Object.keys(requestStatusLabels), labelFor: (value) => requestStatusLabels[value], match: (row, value) => row.status === value }] });
  container.append(panel);
  if (selectedId) {
    const selected = rows.find((row) => row.id === selectedId);
    if (selected) container.querySelector(".workflow-panel")?.classList.add("selected-record-panel");
  }
}

function showSupplierForm({ supplier, user, toast, navigate }) {
  showFormDialog({
    title: supplier ? `Edit ${supplier.name}` : "Add demo supplier or factory",
    description: "Use a fictional name in this frontend demonstration. No real company supplier information is built into these samples.",
    fields: [
      { name: "name", label: "Supplier / factory name", required: true, value: supplier?.name || "", placeholder: "Example: Demo Components Works" },
      { name: "type", label: "Record type", type: "select", required: true, value: supplier?.type || "supplier", options: supplierTypes },
      { name: "notes", label: "Notes", type: "textarea", value: supplier?.notes || "" }
    ],
    submitLabel: supplier ? "Save supplier" : "Add supplier",
    onSubmit(values) {
      const result = supplier ? updateSupplier(supplier.id, values, user.id) : addSupplier(values, user.id);
      return resultToast(result, toast, supplier ? "Demo supplier updated." : "Demo supplier added.", () => navigate("suppliers"));
    }
  });
}

function renderSuppliers(container, context) {
  const { data, user, toast, navigate } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, "Suppliers / factories", "Fictional directory for price comparison. Add real supplier records only after company approval.", manager ? [makeButton("Add supplier / factory", () => showSupplierForm({ user, toast, navigate }), "button button-primary")] : []);
  const rows = data.suppliers.map((supplier) => ({ ...supplier, offersCount: data.supplierOffers.filter((offer) => offer.supplierId === supplier.id).length, searchText: `${supplier.name} ${supplier.type} ${supplier.notes}` }));
  const panel = makePanel("Supplier directory", "Supplier IDs are shared with price offers, purchases, and purchase invoices.");
  const columns = [
    { key: "name", label: "Supplier / factory", render: (row) => { const el = createElement("span"); el.append(createElement("strong", "", row.name), createElement("small", "", row.id)); return el; } },
    { key: "type", label: "Type", render: (row) => row.type === "factory" ? "Factory" : "Supplier" },
    { key: "offersCount", label: "Recorded offers", sortValue: (row) => row.offersCount },
    { key: "notes", label: "Notes" },
    ...(manager ? [{ key: "actions", label: "Actions", sortable: false, render: (row) => actionGroup([{ label: "Edit", onClick: () => showSupplierForm({ supplier: row, user, toast, navigate }) }]) }] : [])
  ];
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search supplier, type, or notes", emptyTitle: "No suppliers yet", emptyText: manager ? "Add a fictional demo supplier for price records." : "The supplier list will appear here." });
  container.append(panel);
}

function renderSupplierPrices(container, context) {
  const { data, user, navigate } = context;
  addPageHeader(container, "Supplier price records", "Compare recorded factory and supplier offers. Lowest available is a reference only; selection remains a manager decision.", [makeButton("Open price comparison", () => navigate("price-comparison"), "button button-primary")]);
  const rows = data.supplierOffers.map((offer) => {
    const request = getPurchaseRequest(data, offer.purchaseRequestId);
    const component = getComponent(data, offer.componentId);
    const tender = request && getTender(data, request.tenderId);
    const supplier = data.suppliers.find((item) => item.id === offer.supplierId);
    const rep = repAccounts.find((item) => item.id === offer.salesRepresentativeId);
    return { ...offer, request, component, tender, supplier, rep, searchText: `${offer.offerNumber} ${supplier?.name} ${component?.name} ${tender?.tenderNumber} ${request?.requestNumber}` };
  });
  const panel = makePanel("Price record register", "Every price record references the request, tender, component, supplier, and representative IDs.");
  renderDataTable({ container: panel, rows, columns: [
    { key: "offerNumber", label: "Price record" }, { key: "request", label: "Request", render: (row) => row.request?.requestNumber || "—" },
    { key: "supplier", label: "Supplier / factory", render: (row) => row.supplier?.name || "—" }, { key: "component", label: "Component", render: (row) => row.component?.name || "—" },
    { key: "purchaseOrderId", label: "Supply order", render: (row) => data.purchaseOrders.find((item) => item.id === row.purchaseOrderId)?.purchaseOrderNumber || "—" },
    { key: "salesRepresentativeId", label: "Representative", render: (row) => repAccounts.find((item) => item.id === row.salesRepresentativeId)?.fullName || "—" },
    { key: "quantity", label: "Quantity" }, { key: "unitPrice", label: "Unit price", sortValue: (row) => row.unitPrice, render: (row) => formatDemoMoney(row.unitPrice) },
    { key: "totalPrice", label: "Total", sortValue: (row) => row.totalPrice, render: (row) => formatDemoMoney(row.totalPrice) },
    { key: "offerDate", label: "Offer date", sortValue: (row) => row.offerDate, render: (row) => dateLabel(row.offerDate) },
    { key: "status", label: "Decision", render: (row) => makeStatusBadge(row.status, row.status === "selected" ? "Manager selected" : "Available") }
  ], pageSize: 8, searchPlaceholder: "Search record, supplier, component, tender, or request", filters: [{ label: "Filter by decision", options: ["available", "selected"], labelFor: (value) => value === "selected" ? "Manager selected" : "Available", match: (row, value) => row.status === value }] });
  container.append(panel);
}

// Shows what the warehouse did with an invoice's goods, so accounting can check before paying.
function warehouseText(data, invoice) {
  if (invoice.receivedQuantity === undefined) return "Not received yet";
  let returned = 0;
  for (const entry of data.factoryReturns || []) {
    if (entry.purchaseInvoiceId === invoice.id) returned += Number(entry.quantity);
  }
  return `Received ${invoice.receivedQuantity} · defective ${invoice.defectiveQuantity} · returned to factory ${returned}`;
}

function renderInvoices(container, context) {
  const { data, user, toast, navigate } = context;
  const accountant = user.roleId === "accountant";
  const representative = user.roleId === "representative";
  const rows = data.purchaseInvoices.filter((invoice) => accountant || (representative && invoice.salesRepresentativeId === user.id) || user.roleId === "manager").map((invoice) => {
    const supplier = data.suppliers.find((item) => item.id === invoice.supplierId);
    const tender = getTender(data, invoice.tenderId);
    const request = getPurchaseRequest(data, invoice.purchaseRequestId);
    return { ...invoice, supplier, tender, request, searchText: `${invoice.invoiceNumber} ${supplier?.name} ${tender?.tenderNumber} ${request?.requestNumber} ${invoice.accountingStatus}` };
  });
  addPageHeader(container, "Purchase invoices", accountant ? "Invoices forwarded to accounting. Mark when invoice information is received." : "Purchase invoice information recorded by representatives and linked to its request and supply order.");
  const panel = makePanel("Purchase invoice register", "Sample EGP amounts are illustrative. This demo does not post accounting entries.");
  const columns = [
    { key: "invoiceNumber", label: "Invoice", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.invoiceNumber), createElement("small", "", row.request?.requestNumber || "—")); return cell; } },
    { key: "supplier", label: "Supplier", render: (row) => row.supplier?.name || "—" },
    { key: "tender", label: "Tender", render: (row) => row.tender?.tenderNumber || "—" },
    { key: "componentId", label: "Component", render: (row) => getComponent(data, row.componentId)?.name || "—" },
    { key: "purchaseOrderId", label: "Purchase order", render: (row) => data.purchaseOrders.find((item) => item.id === row.purchaseOrderId)?.purchaseOrderNumber || "—" },
    { key: "invoiceDate", label: "Invoice date", sortValue: (row) => row.invoiceDate, render: (row) => dateLabel(row.invoiceDate) },
    { key: "amount", label: "Amount (demo EGP)", sortValue: (row) => row.amount, render: (row) => formatDemoMoney(row.amount) },
    { key: "warehouse", label: "Warehouse receipt", sortable: false, render: (row) => warehouseText(data, row) },
    { key: "accountingStatus", label: "Accounting receipt", render: (row) => row.cancelled ? makeStatusBadge("cancelled", "Cancelled") : makeStatusBadge(row.accountingStatus, row.accountingStatus === "received" ? "Received" : "Pending") },
    ...(accountant ? [{ key: "actions", label: "Actions", sortable: false, render: (row) => {
      if (row.accountingStatus !== "pending") return "—";
      return actionGroup([{ label: "Mark received", onClick: () => showConfirmDialog(`Mark ${row.invoiceNumber} as received by accounting?`, () => resultToast(markInvoiceReceived(row.id, user.id), toast, "Invoice marked received by accounting.", () => navigate("purchase-invoices")), "Confirm invoice receipt") }]);
    } }] : [])
  ];
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search invoice, supplier, tender, or request", filters: [{ label: "Filter by accounting receipt", options: ["pending", "received"], labelFor: (value) => value === "pending" ? "Pending" : "Received", match: (row, value) => row.accountingStatus === value }] });
  container.append(panel);
}

function showPurchaseForm(request, data, user, toast, navigate) {
  const offer = data.supplierOffers.find((item) => item.id === request.selectedSupplierOfferId);
  if (!offer) { toast("A manager-selected offer is required before recording the purchase."); return; }
  const supplier = data.suppliers.find((item) => item.id === offer.supplierId);
  showFormDialog({
    title: `Record purchase for ${request.requestNumber}`,
    description: `Selected offer: ${offer.offerNumber} · ${supplier?.name || "Supplier"}. The purchase creates a linked invoice record for accounting.`,
    fields: [
      { name: "unitPrice", label: "Final unit price (sample EGP)", type: "number", min: "0.01", step: "0.01", required: true, value: offer.unitPrice },
      { name: "invoiceNumber", label: "Purchase invoice number", required: true, value: "", placeholder: "Example: PINV-DEMO-004" },
      { name: "invoiceDate", label: "Invoice date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
      { name: "notes", label: "Invoice notes", type: "textarea", value: "" }
    ],
    submitLabel: "Record purchase and invoice",
    onSubmit(values) {
      if (Number(values.unitPrice) <= 0) { toast("Unit price must be above zero."); return false; }
      return resultToast(recordPurchase(request.id, values, user.id), toast, "Purchase and invoice recorded for accounting.", () => navigate("purchase-requests", { id: request.id }));
    }
  });
}

function renderPurchaseRequestDetails(container, context) {
  const { data, user, toast, navigate, params } = context;
  const request = getPurchaseRequest(data, params.get("id"));
  const manager = user.roleId === "manager";
  if (!request || (!manager && request.assignedRepresentativeId !== user.id)) {
    addPageHeader(container, "Purchase request details", "This request is not available to your role or could not be found.", [makeButton("Purchase requests", () => navigate("purchase-requests"))]);
    return;
  }
  const tender = getTender(data, request.tenderId);
  const component = getComponent(data, request.componentId);
  const order = data.purchaseOrders.find((item) => item.id === request.purchaseOrderId);
  const representative = repAccounts.find((item) => item.id === request.assignedRepresentativeId);
  const actions = [makeButton("Price comparison", () => navigate("price-comparison", { requestId: request.id }))];
  if (manager && !["purchased", "handed-over"].includes(request.status)) actions.push(makeButton("Assign / edit", () => showAssignmentForm(request, data, user, toast, navigate)));
  if (!manager && ["assigned", "pricing"].includes(request.status)) actions.push(makeButton("Record supplier price", () => navigate("price-comparison", { requestId: request.id }), "button button-primary"));
  if (!manager && request.status === "offer-selected") actions.push(makeButton("Record purchase", () => showPurchaseForm(request, data, user, toast, navigate), "button button-primary"));
  if (!manager && request.status === "purchased") actions.push(makeButton("Warehouse handover", () => showConfirmDialog(`Record warehouse handover for ${request.requestNumber}? Inventory will not change in this demo.`, () => resultToast(handOverPurchase(request.purchaseId, user.id), toast, "Warehouse handover recorded. Inventory has not been changed.", () => navigate("purchase-request-details", { id: request.id })), "Confirm warehouse handover"), "button button-primary"));
  addPageHeader(container, request.requestNumber, "Purchase request detail and linked procurement records.", [makeButton("Back to requests", () => navigate("purchase-requests")), ...actions]);

  const details = createElement("section", "detail-banner");
  const copy = createElement("div");
  copy.append(createElement("div", "eyebrow", request.id), createElement("h1", "", component?.name || "Component unavailable"), createElement("p", "", component?.modelSpec || "No specification found."));
  const meta = createElement("div", "detail-meta");
  for (const [label, value] of [["Tender", tender?.tenderNumber], ["Purchase order", order?.purchaseOrderNumber], ["Representative", representative?.fullName], ["Quantity", `${request.requestedQuantity} ${component?.unit || "unit"}`]]) {
    const item = createElement("span"); item.append(createElement("strong", "", `${label}: `), document.createTextNode(value || "—")); meta.append(item);
  }
  copy.append(meta);
  const status = createElement("div", "detail-actions");
  status.append(statusBadge(request.status));
  details.append(copy, status); container.append(details);

  const offers = data.supplierOffers.filter((offer) => offer.purchaseRequestId === request.id).map((offer) => ({ ...offer, supplier: data.suppliers.find((item) => item.id === offer.supplierId), rowClass: offer.status === "available" && offer.unitPrice === Math.min(...data.supplierOffers.filter((item) => item.purchaseRequestId === request.id && item.status === "available").map((item) => item.unitPrice)) ? "lowest-offer-row" : "" }));
  const offerPanel = makePanel("Supplier price offers", manager ? "Choose Price comparison to make the final supplier decision." : "Offers stay unselected until the manager records a choice.");
  renderDataTable({ container: offerPanel, rows: offers, pageSize: 6, searchPlaceholder: "Search offers or suppliers", columns: [
    { key: "offerNumber", label: "Offer" }, { key: "supplier", label: "Supplier / factory", render: (row) => row.supplier?.name || "—" },
    { key: "quantity", label: "Quantity" }, { key: "unitPrice", label: "Unit price", sortValue: (row) => row.unitPrice, render: (row) => { const cell = createElement("span"); cell.append(document.createTextNode(formatDemoMoney(row.unitPrice))); if (row.rowClass) cell.append(createElement("small", "lowest-label", "Lowest available")); return cell; } },
    { key: "totalPrice", label: "Total", sortValue: (row) => row.totalPrice, render: (row) => formatDemoMoney(row.totalPrice) }, { key: "offerDate", label: "Offer date", render: (row) => dateLabel(row.offerDate) },
    { key: "status", label: "Decision", render: (row) => makeStatusBadge(row.status, row.status === "selected" ? "Manager selected" : "Available") }
  ], emptyTitle: "No supplier offers yet", emptyText: "Supplier price records will appear here after the representative records them." });
  container.append(offerPanel);

  const purchase = data.purchases.find((item) => item.id === request.purchaseId);
  const invoice = data.purchaseInvoices.find((item) => item.id === request.purchaseInvoiceId);
  const purchasePanel = makePanel("Purchase and invoice", "Invoice details are shared with accounting; this demo does not post ledger entries.");
  if (purchase) {
    const summary = createElement("div", "detail-meta");
    for (const [label, value] of [["Purchase ID", purchase.id], ["Supplier", data.suppliers.find((item) => item.id === purchase.supplierId)?.name], ["Quantity", purchase.quantity], ["Unit price", formatDemoMoney(purchase.unitPrice)], ["Total", formatDemoMoney(purchase.totalPrice)], ["Warehouse handover", purchase.warehouseHandoverStatus]]) {
      const item = createElement("span"); item.append(createElement("strong", "", `${label}: `), document.createTextNode(String(value ?? "—"))); summary.append(item);
    }
    purchasePanel.append(summary);
  } else purchasePanel.append(createElement("div", "workflow-empty", "No purchase is recorded yet."));
  if (invoice) {
    const summary = createElement("div", "detail-meta");
    for (const [label, value] of [["Invoice", invoice.invoiceNumber], ["Invoice ID", invoice.id], ["Invoice date", dateLabel(invoice.invoiceDate)], ["Amount", formatDemoMoney(invoice.amount)], ["Accounting receipt", invoice.accountingStatus]]) {
      const item = createElement("span"); item.append(createElement("strong", "", `${label}: `), document.createTextNode(String(value ?? "—"))); summary.append(item);
    }
    purchasePanel.append(summary);
  }
  container.append(purchasePanel);
}

function renderProcurementHistory(container, context) {
  const { data, user, pageId } = context;
  const allLinks = ["tenderId", "purchaseRequestId", "componentId", "supplierId", "purchaseOrderId", "invoiceId"];
  const events = data.activityHistory.filter((event) => user.roleId === "manager" || user.roleId === "accountant" || event.actorId === user.id || event.salesRepresentativeId === user.id).map((event) => ({ ...event, searchText: `${event.action} ${allLinks.map((key) => event[key] || "").join(" ")} ${event.actorId}` }));
  const isRepHistory = pageId === "activity-history";
  addPageHeader(container, isRepHistory ? "Activity history" : "Procurement history", isRepHistory ? "Recorded activity for your assigned tender and purchasing work." : "Recorded procurement actions with linked record IDs for future audit support.");
  const panel = makePanel("Activity register", "Activity records are browser demo data, not an immutable audit log.");
  renderDataTable({ container: panel, rows: events, columns: [
    { key: "createdAt", label: "When", sortValue: (row) => row.createdAt, render: (row) => new Date(row.createdAt).toLocaleString() },
    { key: "action", label: "Activity" }, { key: "actorId", label: "User ID" },
    { key: "links", label: "Linked records", render: (row) => allLinks.filter((key) => row[key]).map((key) => `${key.replace("Id", "")}: ${row[key]}`).join(" · ") || "—" }
  ], pageSize: 10, searchPlaceholder: "Search activity or linked record ID", emptyTitle: "No activity recorded", emptyText: "Procurement actions will appear here." });
  container.append(panel);
}

const procurementPageIds = new Set(["procurement", "purchase-requests", "purchase-request-details", "suppliers", "supplier-prices", "purchase-invoices", "procurement-history", "activity-history"]);

function renderProcurementPage(context) {
  const { container, pageId, user } = context;
  const data = getWorkflowData();
  const pageContext = { ...context, data };
  container.replaceChildren();
  if (pageId === "procurement") renderProcurementHome(container, pageContext);
  else if (pageId === "purchase-requests") renderPurchaseRequests(container, pageContext);
  else if (pageId === "purchase-request-details") renderPurchaseRequestDetails(container, pageContext);
  else if (pageId === "suppliers") renderSuppliers(container, pageContext);
  else if (pageId === "supplier-prices") renderSupplierPrices(container, pageContext);
  else if (pageId === "purchase-invoices") renderInvoices(container, pageContext);
  else if (pageId === "procurement-history" || pageId === "activity-history") renderProcurementHistory(container, pageContext);
}

Object.assign(window.ERP, { warehouseText, procurementPageIds, renderProcurementPage });
})();
