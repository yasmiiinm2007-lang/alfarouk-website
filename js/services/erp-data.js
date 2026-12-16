// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { demoErpSeed } = window.ESTS;
const { createId, readStorage, writeStorage } = window.ESTS;

const DATA_KEY = "workflow-data";

const tenderStatuses = ["new", "under-review", "pricing", "submitted", "awarded", "rejected"];
const executionStatuses = ["not-started", "pending", "delivered", "closed"];

function copyData(value) {
  return JSON.parse(JSON.stringify(value));
}

function getWorkflowData() {
  const savedData = readStorage(DATA_KEY, null);
  if (savedData && Array.isArray(savedData.tenders) && Array.isArray(savedData.components)) {
    savedData.pscContacts = savedData.pscContacts || [];
    savedData.companySubmissions = savedData.companySubmissions || [];
    savedData.powersOfAttorney = savedData.powersOfAttorney || [];
    savedData.signedDocuments = savedData.signedDocuments || [];
    savedData.pscCollections = savedData.pscCollections || [];
    return savedData;
  }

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

function makeRecordNumber(prefix, list) {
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

function createTender(fields) {
  const data = getWorkflowData();
  const tender = {
    id: createId("tender"),
    tenderNumber: makeRecordNumber("TDR", data.tenders),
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
  return saveAndReturn(data, tender);
}

function updateTender(tenderId, fields) {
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
  return saveAndReturn(data, tender);
}

function addTenderComponent(tenderId, fields) {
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
  return saveAndReturn(data, component);
}

function updateTenderComponent(componentId, fields) {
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
  return saveAndReturn(data, component);
}

function removeTenderComponent(componentId) {
  const data = getWorkflowData();
  const component = getComponent(data, componentId);
  if (!component) return { ok: false, reason: "not-found" };
  const hasPurchaseRequest = data.purchaseRequests.some((item) => item.componentId === componentId);
  if (hasPurchaseRequest) return { ok: false, reason: "component-in-use" };

  data.components = data.components.filter((item) => item.id !== componentId);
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

function transitionTender(tenderId, nextStatus) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "tender-not-found" };
  if (!tenderTransitions[tender.status]?.includes(nextStatus)) return { ok: false, reason: "invalid-transition" };

  tender.status = nextStatus;
  return saveAndReturn(data, tender);
}

function submitTenderBid(tenderId, fields) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "tender-not-found" };
  if (tender.status !== "pricing") return { ok: false, reason: "tender-not-ready" };

  const bid = {
    id: createId("submitted-bid"),
    bidNumber: makeRecordNumber("BID", data.submittedBids),
    tenderId,
    amount: Number(fields.amount),
    submittedAt: fields.submittedAt,
    notes: fields.notes.trim(),
    status: "submitted"
  };
  data.submittedBids.unshift(bid);
  tender.status = "submitted";
  return saveAndReturn(data, bid);
}

function recordSupplyOrder(tenderId, fields) {
  const data = getWorkflowData();
  const tender = getTender(data, tenderId);
  if (!tender) return { ok: false, reason: "tender-not-found" };
  if (tender.status !== "awarded") return { ok: false, reason: "tender-not-awarded" };
  const existingOrder = data.supplyOrders.find((item) => item.tenderId === tenderId);
  if (existingOrder) return { ok: false, reason: "order-exists" };

  const order = {
    id: createId("supply-order"),
    supplyOrderNumber: (fields.supplyOrderNumber || "").trim() || makeRecordNumber("SO", data.supplyOrders),
    tenderId,
    status: "pending",
    receivedDate: fields.receivedDate,
    notes: fields.notes.trim()
  };
  data.supplyOrders.unshift(order);
  tender.executionStatus = "pending";
  return saveAndReturn(data, order);
}

function createPurchaseRequest(fields) {
  const data = getWorkflowData();
  const tender = getTender(data, fields.tenderId);
  const component = getComponent(data, fields.componentId);
  const order = data.supplyOrders.find((item) => item.id === fields.supplyOrderId && item.tenderId === fields.tenderId);
  if (!tender || !component || !order || component.tenderId !== tender.id) return { ok: false, reason: "invalid-links" };
  if (tender.status !== "awarded") return { ok: false, reason: "tender-not-awarded" };
  const openRequest = data.purchaseRequests.find((item) => item.componentId === component.id && item.status !== "handed-over");
  if (openRequest) return { ok: false, reason: "request-exists" };

  const request = {
    id: createId("request"),
    requestNumber: makeRecordNumber("PR", data.purchaseRequests),
    tenderId: tender.id,
    componentId: component.id,
    supplyOrderId: order.id,
    requestedQuantity: Number(fields.requestedQuantity),
    assignedRepresentativeId: fields.assignedRepresentativeId,
    status: "assigned",
    selectedManufacturerPriceId: "",
    purchaseId: "",
    purchaseInvoiceId: "",
    createdAt: new Date().toISOString()
  };
  data.purchaseRequests.unshift(request);
  return saveAndReturn(data, request);
}

function updatePurchaseRequestAssignment(requestId, assignedRepresentativeId, requestedQuantity) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  if (!request) return { ok: false, reason: "not-found" };
  if (["purchased", "handed-over"].includes(request.status)) return { ok: false, reason: "request-already-purchased" };

  request.assignedRepresentativeId = assignedRepresentativeId;
  request.requestedQuantity = Number(requestedQuantity);
  return saveAndReturn(data, request);
}

function addSupplier(fields) {
  const data = getWorkflowData();
  const duplicate = data.suppliers.some((item) => item.name.toLowerCase() === fields.name.trim().toLowerCase());
  if (duplicate) return { ok: false, reason: "supplier-exists" };

  const supplier = {
    id: createId("supplier"),
    name: fields.name.trim(),
    type: fields.type,
    notes: fields.notes.trim()
  };
  data.suppliers.push(supplier);
  return saveAndReturn(data, supplier);
}

function updateSupplier(supplierId, fields) {
  const data = getWorkflowData();
  const supplier = data.suppliers.find((item) => item.id === supplierId);
  if (!supplier) return { ok: false, reason: "not-found" };

  Object.assign(supplier, {
    name: fields.name.trim(),
    type: fields.type,
    notes: fields.notes.trim()
  });
  return saveAndReturn(data, supplier);
}

function recordManufacturerPrice(requestId, fields, actorId) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  const component = request && getComponent(data, request.componentId);
  const supplier = data.suppliers.find((item) => item.id === fields.supplierId);
  if (!request || !component || !supplier) return { ok: false, reason: "invalid-links" };

  const quantity = Number(fields.quantity);
  const unitPrice = Number(fields.unitPrice);
  const priceRecord = {
    id: createId("manufacturer-price"),
    priceNumber: makeRecordNumber("PRC", data.manufacturerPrices),
    purchaseRequestId: request.id,
    tenderId: request.tenderId,
    componentId: component.id,
    supplyOrderId: request.supplyOrderId,
    supplierId: supplier.id,
    salesRepresentativeId: actorId,
    quantity,
    unitPrice,
    totalPrice: Number((quantity * unitPrice).toFixed(2)),
    priceDate: fields.priceDate,
    notes: fields.notes.trim(),
    status: "available",
    selectedByManagerId: ""
  };
  data.manufacturerPrices.unshift(priceRecord);
  if (request.status === "assigned") request.status = "pricing";
  return saveAndReturn(data, priceRecord);
}

function selectManufacturerPrice(requestId, priceId, actorId) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  const priceRecord = data.manufacturerPrices.find((item) => item.id === priceId && item.purchaseRequestId === requestId && item.status === "available");
  if (!request || !priceRecord) return { ok: false, reason: "price-not-available" };
  if (request.selectedManufacturerPriceId) return { ok: false, reason: "price-already-selected" };
  if (Number(priceRecord.quantity) < Number(request.requestedQuantity)) return { ok: false, reason: "insufficient-quantity" };

  request.status = "price-selected";
  request.selectedManufacturerPriceId = priceRecord.id;
  priceRecord.status = "selected";
  priceRecord.selectedByManagerId = actorId;
  return saveAndReturn(data, priceRecord);
}

function recordPurchase(requestId, fields, actorId) {
  const data = getWorkflowData();
  const request = getPurchaseRequest(data, requestId);
  if (!request || request.status !== "price-selected") return { ok: false, reason: "price-not-selected" };
  const priceRecord = data.manufacturerPrices.find((item) => item.id === request.selectedManufacturerPriceId);
  if (!priceRecord) return { ok: false, reason: "price-not-found" };
  const duplicateInvoice = data.purchaseInvoices.some((item) => item.invoiceNumber.toLowerCase() === fields.invoiceNumber.trim().toLowerCase());
  if (duplicateInvoice) return { ok: false, reason: "invoice-exists" };

  const unitPrice = Number(fields.unitPrice);
  const quantity = Number(request.requestedQuantity);
  const totalPrice = Number((unitPrice * quantity).toFixed(2));
  const purchase = {
    id: createId("purchase"),
    purchaseRequestId: request.id,
    purchaseInvoiceId: "",
    tenderId: request.tenderId,
    componentId: request.componentId,
    supplyOrderId: request.supplyOrderId,
    manufacturerPriceId: priceRecord.id,
    supplierId: priceRecord.supplierId,
    salesRepresentativeId: actorId,
    quantity,
    unitPrice,
    totalPrice,
    status: "purchased",
    purchasedAt: new Date().toISOString(),
    warehouseHandoverStatus: "pending"
  };
  const invoice = {
    id: createId("invoice"),
    invoiceNumber: fields.invoiceNumber.trim(),
    purchaseId: purchase.id,
    purchaseRequestId: request.id,
    componentId: request.componentId,
    tenderId: request.tenderId,
    supplyOrderId: request.supplyOrderId,
    supplierId: priceRecord.supplierId,
    salesRepresentativeId: actorId,
    invoiceDate: fields.invoiceDate,
    amount: totalPrice,
    accountingStatus: "pending",
    notes: fields.notes.trim()
  };

  purchase.purchaseInvoiceId = invoice.id;
  request.status = "purchased";
  request.purchaseId = purchase.id;
  request.purchaseInvoiceId = invoice.id;
  data.purchases.unshift(purchase);
  data.purchaseInvoices.unshift(invoice);
  return saveAndReturn(data, { purchase, invoice });
}

function handOverPurchase(purchaseId, actorId) {
  const data = getWorkflowData();
  const purchase = data.purchases.find((item) => item.id === purchaseId);
  if (!purchase || purchase.status !== "purchased") return { ok: false, reason: "purchase-not-ready" };
  const request = getPurchaseRequest(data, purchase.purchaseRequestId);
  if (!request) return { ok: false, reason: "request-not-found" };

  purchase.status = "handed-over";
  purchase.warehouseHandoverStatus = "handed-over";
  request.status = "handed-over";
  data.warehouseHandovers.unshift({
    id: createId("handover"),
    purchaseId: purchase.id,
    purchaseRequestId: request.id,
    salesRepresentativeId: actorId,
    handedOverAt: new Date().toISOString()
  });
  return saveAndReturn(data, purchase);
}

function updateSupplyOrderStatus(orderId, nextStatus) {
  const data = getWorkflowData();
  const order = data.supplyOrders.find((item) => item.id === orderId);
  if (!order) return { ok: false, reason: "not-found" };
  const allowedNext = { pending: ["delivered"], delivered: ["closed"], closed: [] };
  if (!allowedNext[order.status]?.includes(nextStatus)) return { ok: false, reason: "invalid-transition" };

  order.status = nextStatus;
  const tender = getTender(data, order.tenderId);
  if (tender) tender.executionStatus = nextStatus;
  return saveAndReturn(data, order);
}

function markInvoiceReceived(invoiceId, actorId) {
  const data = getWorkflowData();
  const invoice = data.purchaseInvoices.find((item) => item.id === invoiceId);
  if (!invoice) return { ok: false, reason: "not-found" };
  invoice.accountingStatus = "received";
  invoice.receivedByAccountantId = actorId;
  invoice.receivedAt = new Date().toISOString();
  return saveAndReturn(data, invoice);
}

function recordPscContact(fields, actorId) {
  const data = getWorkflowData();
  const contact = {
    id: createId("psc-contact"),
    tenderId: fields.tenderId || "",
    channel: fields.channel,
    contactDate: fields.contactDate,
    notes: fields.notes.trim(),
    actorId
  };
  data.pscContacts.unshift(contact);
  return saveAndReturn(data, contact);
}

function recordCompanySubmission(fields, actorId) {
  const data = getWorkflowData();
  const submission = {
    id: createId("company-sub"),
    tenderId: fields.tenderId,
    submittedDate: fields.submittedDate,
    notes: fields.notes.trim(),
    actorId
  };
  data.companySubmissions.unshift(submission);
  return saveAndReturn(data, submission);
}

function grantPowerOfAttorney(fields, actorId) {
  const data = getWorkflowData();
  const poa = {
    id: createId("poa"),
    date: fields.date,
    status: fields.status,
    actorId
  };
  data.powersOfAttorney.unshift(poa);
  return saveAndReturn(data, poa);
}

function recordSignedDocument(fields, actorId, roleId) {
  const data = getWorkflowData();
  const doc = {
    id: createId("signed-doc"),
    documentName: fields.documentName.trim(),
    date: fields.date,
    actorId,
    roleId
  };
  data.signedDocuments.unshift(doc);
  return saveAndReturn(data, doc);
}

function recordPscCollection(fields, actorId) {
  const data = getWorkflowData();
  const entry = {
    id: createId("psc-collection"),
    tenderId: fields.tenderId || "",
    paymentMethod: fields.paymentMethod,
    paymentAmount: Number(fields.paymentAmount || 0),
    invoiceType: fields.invoiceType,
    invoiceReference: fields.invoiceReference.trim(),
    collectionDate: fields.collectionDate,
    notes: fields.notes.trim(),
    actorId
  };
  data.pscCollections.unshift(entry);
  return saveAndReturn(data, entry);
}

Object.assign(window.ESTS, {
  tenderStatuses, executionStatuses, getWorkflowData, saveWorkflowData, getTender, getComponent, getPurchaseRequest,
  createTender, updateTender, addTenderComponent, updateTenderComponent, removeTenderComponent, transitionTender,
  submitTenderBid, recordSupplyOrder, createPurchaseRequest, updatePurchaseRequestAssignment,
  addSupplier, updateSupplier, recordManufacturerPrice, selectManufacturerPrice,
  recordPurchase, handOverPurchase, updateSupplyOrderStatus, markInvoiceReceived,
  recordPscContact, recordCompanySubmission, grantPowerOfAttorney, recordSignedDocument, recordPscCollection
});
})();
