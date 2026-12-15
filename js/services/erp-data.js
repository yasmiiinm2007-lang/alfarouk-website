// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};
const { demoErpSeed } = window.ERP;
const { createId, readStorage, writeStorage } = window.ERP;

const DATA_KEY = "workflow-data";

const tenderStatuses = ["new", "under-review", "pricing", "submitted", "awarded", "rejected"];
const executionStatuses = ["not-started", "purchase-order-received", "in-progress", "completed"];

function copyData(value) {
  return JSON.parse(JSON.stringify(value));
}

function getWorkflowData() {
  const savedData = readStorage(DATA_KEY, null);
  if (savedData && Array.isArray(savedData.tenders) && Array.isArray(savedData.components)) return savedData;

  const seedCopy = copyData(demoErpSeed);
  writeStorage(DATA_KEY, seedCopy);
  return seedCopy;
}

function saveWorkflowData(data) {
  return writeStorage(DATA_KEY, data);
}

function saveAndReturn(data, value) {
  if (!saveWorkflowData(data)) return { ok: false, reason: "storage-unavailable" };
  return { ok: true, value };
}

function addActivity(data, actorId, action, links = {}) {
  data.activityHistory.unshift({
    id: createId("activity"),
    actorId,
    action,
    ...links,
    createdAt: new Date().toISOString()
  });
}

function makeRecordNumber(prefix, list, property) {
  return `${prefix}-DEMO-${String(list.length + 1).padStart(3, "0")}`;
}

function getTender(data, tenderId) {
  return data.tenders.find((item) => item.id === tenderId) || null;
}

function getComponent(data, componentId) {
  return data.components.find((item) => item.id === componentId) || null;
}

function getPurchaseRequest(data, requestId) {
  return data.purchaseRequests.find((item) => item.id === requestId) || null;
}

function createTender(fields, actorId) {
  const data = getWorkflowData();
  const tender = {
    id: createId("tender"),
    tenderNumber: makeRecordNumber("TDR", data.tenders, "tenderNumber"),
    name: fields.name.trim(),
    organization: fields.organization.trim(),
    description: fields.description.trim(),
    submissionDate: fields.submissionDate,
    deadline: fields.deadline,
    status: "new",
    executionStatus: "not-started",
    notes: fields.notes.trim(),
    attachmentNames: fields.attachmentNames || [],
    createdAt: new Date().toISOString()
  };
  data.tenders.unshift(tender);
  addActivity(data, actorId, `Created tender ${tender.tenderNumber}`, { tenderId: tender.id });
  return saveAndReturn(data, tender);
}

function updateTender(tenderId, fields, actorId) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "not-found" };

  Object.assign(tender, {
    name: fields.name.trim(),
    organization: fields.organization.trim(),
    description: fields.description.trim(),
    submissionDate: fields.submissionDate,
    deadline: fields.deadline,
    notes: fields.notes.trim(),
    attachmentNames: fields.attachmentNames || tender.attachmentNames || []
  });
  addActivity(data, actorId, `Updated tender ${tender.tenderNumber}`, { tenderId });
  return saveAndReturn(data, tender);
}

function addTenderComponent(tenderId, fields, actorId) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "tender-not-found" };

  const component = {
    id: createId("component"),
    tenderId,
    name: fields.name.trim(),
    modelSpec: fields.modelSpec.trim(),
    requiredQuantity: Number(fields.requiredQuantity),
    unit: fields.unit.trim(),
    estimatedUnitPrice: Number(fields.estimatedUnitPrice || 0),
    availability: fields.availability || "unknown",
    notes: fields.notes.trim()
  };
  data.components.push(component);
  addActivity(data, actorId, `Added ${component.name} to ${tender.tenderNumber}`, { tenderId, componentId: component.id });
  return saveAndReturn(data, component);
}

function updateTenderComponent(componentId, fields, actorId) {
  const data = getWorkflowData();
  const component = getComponent(data, componentId);
  if (!component) return { ok: false, reason: "not-found" };

  Object.assign(component, {
    name: fields.name.trim(),
    modelSpec: fields.modelSpec.trim(),
    requiredQuantity: Number(fields.requiredQuantity),
    unit: fields.unit.trim(),
    estimatedUnitPrice: Number(fields.estimatedUnitPrice || 0),
    availability: fields.availability || "unknown",
    notes: fields.notes.trim()
  });
  addActivity(data, actorId, `Updated component ${component.name}`, { tenderId: component.tenderId, componentId });
  return saveAndReturn(data, component);
}

function removeTenderComponent(componentId, actorId) {
  const data = getWorkflowData();
  const component = getComponent(data, componentId);
  if (!component) return { ok: false, reason: "not-found" };
  const hasPurchaseRequest = data.purchaseRequests.some((item) => item.componentId === componentId);
  if (hasPurchaseRequest) return { ok: false, reason: "component-in-use" };

  data.components = data.components.filter((item) => item.id !== componentId);
  addActivity(data, actorId, `Removed component ${component.name}`, { tenderId: component.tenderId, componentId });
  return saveAndReturn(data, component);
}

const tenderTransitions = {
  new: ["under-review"],
  "under-review": ["pricing"],
  pricing: [],
  submitted: ["awarded", "rejected"],
  awarded: [],
  rejected: []
};

function transitionTender(tenderId, nextStatus, actorId) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "tender-not-found" };
  if (!tenderTransitions[tender.status]?.includes(nextStatus)) return { ok: false, reason: "invalid-transition" };

  tender.status = nextStatus;
  addActivity(data, actorId, `Moved ${tender.tenderNumber} to ${nextStatus}`, { tenderId });
  return saveAndReturn(data, tender);
}

function submitTenderOffer(tenderId, fields, actorId) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "tender-not-found" };
  if (tender.status !== "pricing") return { ok: false, reason: "tender-not-ready" };

  const offer = {
    id: createId("submitted-offer"),
    offerNumber: makeRecordNumber("OFR", data.submittedOffers, "offerNumber"),
    tenderId,
    amount: Number(fields.amount),
    submittedAt: fields.submittedAt,
    notes: fields.notes.trim(),
    status: "submitted"
  };
  data.submittedOffers.unshift(offer);
  tender.status = "submitted";
  addActivity(data, actorId, `Submitted offer ${offer.offerNumber} for ${tender.tenderNumber}`, { tenderId, submittedOfferId: offer.id });
  return saveAndReturn(data, offer);
}

function recordPurchaseOrder(tenderId, fields, actorId) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "tender-not-found" };
  if (tender.status !== "awarded") return { ok: false, reason: "tender-not-awarded" };
  const existingOrder = data.purchaseOrders.find((item) => item.tenderId === tenderId);
  if (existingOrder) return { ok: false, reason: "order-exists" };

  const order = {
    id: createId("purchase-order"),
    purchaseOrderNumber: (fields.purchaseOrderNumber || "").trim() || makeRecordNumber("PO", data.purchaseOrders, "purchaseOrderNumber"),
    tenderId,
    status: "purchase-order-received",
    receivedDate: fields.receivedDate,
    notes: fields.notes.trim()
  };
  data.purchaseOrders.unshift(order);
  tender.executionStatus = "purchase-order-received";
  addActivity(data, actorId, `Recorded supply order ${order.purchaseOrderNumber}`, { tenderId, purchaseOrderId: order.id });
  return saveAndReturn(data, order);
}

function createPurchaseRequest(fields, actorId) {
  const data = getWorkflowData();
  const tender = getTender(data, fields.tenderId);
  const component = getComponent(data, fields.componentId);
  const order = data.purchaseOrders.find((item) => item.id === fields.purchaseOrderId && item.tenderId === fields.tenderId);
  if (!tender || !component || component.tenderId !== fields.tenderId || !order) return { ok: false, reason: "invalid-links" };
  if (!Number.isFinite(Number(fields.requestedQuantity)) || Number(fields.requestedQuantity) <= 0 || Number(fields.requestedQuantity) > component.requiredQuantity) return { ok: false, reason: "invalid-quantity" };
  if (tender.status !== "awarded") return { ok: false, reason: "tender-not-awarded" };
  if (data.purchaseRequests.some((item) => item.componentId === component.id && item.status !== "handed-over")) return { ok: false, reason: "request-exists" };

  const request = {
    id: createId("purchase-request"),
    requestNumber: makeRecordNumber("PR", data.purchaseRequests, "requestNumber"),
    tenderId: tender.id,
    componentId: component.id,
    purchaseOrderId: order.id,
    requestedQuantity: Number(fields.requestedQuantity),
    assignedRepresentativeId: fields.assignedRepresentativeId,
    status: "assigned",
    selectedSupplierOfferId: "",
    purchaseId: "",
    purchaseInvoiceId: "",
    createdAt: new Date().toISOString()
  };
  data.purchaseRequests.unshift(request);
  addActivity(data, actorId, `Created ${request.requestNumber} for ${component.name}`, { tenderId: tender.id, componentId: component.id, purchaseRequestId: request.id, purchaseOrderId: order.id });
  return saveAndReturn(data, request);
}

function updatePurchaseRequestAssignment(requestId, representativeId, quantity, actorId) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  if (!request) return { ok: false, reason: "not-found" };
  if (["purchased", "handed-over"].includes(request.status)) return { ok: false, reason: "request-already-purchased" };

  request.assignedRepresentativeId = representativeId;
  request.requestedQuantity = Number(quantity);
  addActivity(data, actorId, `Updated assignment for ${request.requestNumber}`, { tenderId: request.tenderId, componentId: request.componentId, purchaseRequestId: request.id });
  return saveAndReturn(data, request);
}

function addSupplier(fields, actorId) {
  const data = getWorkflowData();
  const normalizedName = fields.name.trim().toLowerCase();
  if (data.suppliers.some((item) => item.name.toLowerCase() === normalizedName)) return { ok: false, reason: "supplier-exists" };

  const supplier = { id: createId("supplier"), name: fields.name.trim(), type: fields.type, notes: fields.notes.trim() };
  data.suppliers.push(supplier);
  addActivity(data, actorId, `Added demo supplier ${supplier.name}`, { supplierId: supplier.id });
  return saveAndReturn(data, supplier);
}

function updateSupplier(supplierId, fields, actorId) {
  const data = getWorkflowData();
  const supplier = data.suppliers.find((item) => item.id === supplierId);
  if (!supplier) return { ok: false, reason: "not-found" };
  const normalizedName = fields.name.trim().toLowerCase();
  if (data.suppliers.some((item) => item.id !== supplierId && item.name.toLowerCase() === normalizedName)) return { ok: false, reason: "supplier-exists" };

  Object.assign(supplier, { name: fields.name.trim(), type: fields.type, notes: fields.notes.trim() });
  addActivity(data, actorId, `Updated demo supplier ${supplier.name}`, { supplierId });
  return saveAndReturn(data, supplier);
}

function recordSupplierOffer(requestId, fields, actorId) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  const supplier = data.suppliers.find((item) => item.id === fields.supplierId);
  const component = request && getComponent(data, request.componentId);
  if (!request || !supplier || !component) return { ok: false, reason: "invalid-links" };
  if (!["assigned", "pricing"].includes(request.status)) return { ok: false, reason: "request-not-open-for-pricing" };

  const offer = {
    id: createId("supplier-offer"),
    offerNumber: makeRecordNumber("SPO", data.supplierOffers, "offerNumber"),
    purchaseRequestId: request.id,
    tenderId: request.tenderId,
    componentId: component.id,
    purchaseOrderId: request.purchaseOrderId,
    supplierId: supplier.id,
    salesRepresentativeId: actorId,
    quantity: Number(fields.quantity),
    unitPrice: Number(fields.unitPrice),
    totalPrice: Number(fields.quantity) * Number(fields.unitPrice),
    offerDate: fields.offerDate,
    notes: fields.notes.trim(),
    status: "available",
    selectedByManagerId: ""
  };
  data.supplierOffers.unshift(offer);
  request.status = "pricing";
  addActivity(data, actorId, `Recorded supplier price ${offer.offerNumber}`, { tenderId: request.tenderId, componentId: component.id, purchaseRequestId: request.id, supplierId: supplier.id });
  return saveAndReturn(data, offer);
}

function selectSupplierOffer(requestId, offerId, actorId) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  const offer = data.supplierOffers.find((item) => item.id === offerId && item.purchaseRequestId === requestId && item.status === "available");
  if (!request || !offer) return { ok: false, reason: "offer-not-available" };
  if (request.status !== "pricing") return { ok: false, reason: "request-not-pricing" };
  if (Number(offer.quantity) < Number(request.requestedQuantity)) return { ok: false, reason: "insufficient-quantity" };

  request.status = "offer-selected";
  request.selectedSupplierOfferId = offer.id;
  offer.status = "selected";
  offer.selectedByManagerId = actorId;
  const order = data.purchaseOrders.find((item) => item.id === request.purchaseOrderId);
  const tender = getTender(data, request.tenderId);
  if (order?.status === "purchase-order-received") order.status = "in-progress";
  if (tender) tender.executionStatus = "in-progress";
  addActivity(data, actorId, `Manager selected ${offer.offerNumber}`, { tenderId: request.tenderId, componentId: request.componentId, purchaseRequestId: request.id, supplierId: offer.supplierId, purchaseOrderId: request.purchaseOrderId });
  return saveAndReturn(data, offer);
}

function recordPurchase(requestId, fields, actorId) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  if (!request || request.status !== "offer-selected") return { ok: false, reason: "offer-not-selected" };
  const offer = data.supplierOffers.find((item) => item.id === request.selectedSupplierOfferId);
  if (!offer) return { ok: false, reason: "offer-not-found" };
  const invoiceNumber = fields.invoiceNumber.trim();
  const takenNumbers = [...data.purchaseInvoices.map((item) => item.invoiceNumber), ...(data.invoices || []).map((item) => item.number)];
  if (takenNumbers.some((number) => number.toLowerCase() === invoiceNumber.toLowerCase())) return { ok: false, reason: "invoice-exists" };

  const purchase = {
    id: createId("purchase"),
    purchaseRequestId: request.id,
    tenderId: request.tenderId,
    componentId: request.componentId,
    purchaseOrderId: request.purchaseOrderId,
    supplierOfferId: offer.id,
    purchaseInvoiceId: "",
    supplierId: offer.supplierId,
    salesRepresentativeId: actorId,
    quantity: request.requestedQuantity,
    unitPrice: Number(fields.unitPrice),
    totalPrice: request.requestedQuantity * Number(fields.unitPrice),
    status: "purchased",
    purchasedAt: new Date().toISOString(),
    warehouseHandoverStatus: "pending"
  };
  const invoice = {
    id: createId("purchase-invoice"),
    invoiceNumber,
    purchaseId: purchase.id,
    purchaseRequestId: request.id,
    componentId: request.componentId,
    tenderId: request.tenderId,
    purchaseOrderId: request.purchaseOrderId,
    supplierId: offer.supplierId,
    salesRepresentativeId: actorId,
    invoiceDate: fields.invoiceDate,
    amount: purchase.totalPrice,
    accountingStatus: "pending",
    notes: fields.notes.trim()
  };
  purchase.purchaseInvoiceId = invoice.id;
  data.purchases.unshift(purchase);
  data.purchaseInvoices.unshift(invoice);
  data.invoiceAudit ||= [];
  data.invoiceAudit.unshift({ id: createId("audit"), reference: invoice.invoiceNumber, action: "Created purchase invoice", previousValue: "", newValue: `EGP ${invoice.amount}`, userId: actorId, at: new Date().toISOString(), reason: "" });
  request.status = "purchased";
  request.purchaseId = purchase.id;
  request.purchaseInvoiceId = invoice.id;
  addActivity(data, actorId, `Recorded purchase and invoice ${invoice.invoiceNumber}`, { tenderId: request.tenderId, componentId: request.componentId, purchaseRequestId: request.id, supplierId: offer.supplierId, purchaseOrderId: request.purchaseOrderId, invoiceId: invoice.id });
  return saveAndReturn(data, { purchase, invoice });
}

function handOverPurchase(purchaseId, actorId) {
  const data = getWorkflowData();
  const purchase = data.purchases.find((item) => item.id === purchaseId);
  const request = purchase && getPurchaseRequest(data, purchase.purchaseRequestId);
  if (!purchase || !request || request.status !== "purchased") return { ok: false, reason: "purchase-not-ready" };

  const handover = {
    id: createId("warehouse-handover"),
    purchaseId: purchase.id,
    purchaseRequestId: request.id,
    tenderId: purchase.tenderId,
    componentId: purchase.componentId,
    quantity: purchase.quantity,
    handedOverById: actorId,
    status: "handed-over",
    handedOverAt: new Date().toISOString()
  };
  data.warehouseHandovers.unshift(handover);
  purchase.warehouseHandoverStatus = "handed-over";
  purchase.status = "handed-over";
  request.status = "handed-over";
  addActivity(data, actorId, `Handed over purchased components from ${request.requestNumber} to the warehouse`, { tenderId: request.tenderId, componentId: request.componentId, purchaseRequestId: request.id, purchaseOrderId: request.purchaseOrderId });
  return saveAndReturn(data, handover);
}

function updatePurchaseOrderStatus(orderId, nextStatus, actorId) {
  const data = getWorkflowData();
  const order = data.purchaseOrders.find((item) => item.id === orderId);
  if (!order) return { ok: false, reason: "not-found" };
  const allowedNext = { "purchase-order-received": ["in-progress"], "in-progress": ["completed"], completed: [] };
  if (!allowedNext[order.status]?.includes(nextStatus)) return { ok: false, reason: "invalid-transition" };

  if (nextStatus === "completed") {
    const requests = data.purchaseRequests.filter((item) => item.purchaseOrderId === order.id);
    if (requests.length === 0 || requests.some((item) => item.status !== "handed-over")) return { ok: false, reason: "handover-incomplete" };
  }
  order.status = nextStatus;
  const tender = getTender(data, order.tenderId);
  if (tender) tender.executionStatus = nextStatus;
  addActivity(data, actorId, `Moved purchase order ${order.purchaseOrderNumber} to ${nextStatus}`, { tenderId: order.tenderId, purchaseOrderId: order.id });
  return saveAndReturn(data, order);
}

function markInvoiceReceived(invoiceId, actorId) {
  const data = getWorkflowData();
  const invoice = data.purchaseInvoices.find((item) => item.id === invoiceId);
  if (!invoice) return { ok: false, reason: "not-found" };
  invoice.accountingStatus = "received";
  invoice.receivedByAccountingId = actorId;
  invoice.receivedAt = new Date().toISOString();
  addActivity(data, actorId, `Marked purchase invoice ${invoice.invoiceNumber} received in accounting`, { tenderId: invoice.tenderId, purchaseRequestId: invoice.purchaseRequestId, purchaseOrderId: invoice.purchaseOrderId, invoiceId: invoice.id });
  return saveAndReturn(data, invoice);
}

Object.assign(window.ERP, { tenderStatuses, executionStatuses, getWorkflowData, saveWorkflowData, getTender, getComponent, getPurchaseRequest, createTender, updateTender, addTenderComponent, updateTenderComponent, removeTenderComponent, transitionTender, submitTenderOffer, recordPurchaseOrder, createPurchaseRequest, updatePurchaseRequestAssignment, addSupplier, updateSupplier, recordSupplierOffer, selectSupplierOffer, recordPurchase, handOverPurchase, updatePurchaseOrderStatus, markInvoiceReceived });
})();
