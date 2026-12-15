// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};
const { demoAccounts } = window.ERP;
const { customsStatusLabels, penaltyStatusLabels, sampleRepresentatives, shipmentStatusLabels } = window.ERP;
const { getComponent, getTender, saveWorkflowData } = window.ERP;
const { createId, localToday } = window.ERP;
const { addMovement, getDeliveryOptions, getInventoryData, getInventoryItem, getNetDelivered, nextNumber, refreshItem } = window.ERP;

// All delivery rules live here. Pages call these functions and never change records directly.

// An order is "open" while its stock is still reserved in the warehouse.
const openStatuses = ["ready", "assigned", "in-transit", "delayed"];

function getDeliveryData() {
  const data = getInventoryData();
  data.deliveryDocuments ||= [];
  data.externalShipments ||= [];
  data.representativeStatus ||= {};
  return data;
}

function getDelivery(data, deliveryId) {
  return data.deliveryOrders.find((entry) => entry.id === deliveryId) || null;
}

function getDocument(data, deliveryId, type) {
  return data.deliveryDocuments.find((entry) => entry.deliveryOrderId === deliveryId && entry.type === type) || null;
}

function getRepresentatives(data) {
  return sampleRepresentatives.map((representative) => ({ ...representative, status: data.representativeStatus[representative.id] || "available" }));
}

function getRepresentativeName(id) {
  return sampleRepresentatives.find((entry) => entry.id === id)?.name || "Not assigned";
}

// The step the order is really at. A delayed order remembers the step it was on.
function getStage(delivery) {
  return delivery.status === "delayed" ? delivery.statusBeforeDelay : delivery.status;
}

function isOverdue(delivery) {
  return openStatuses.includes(delivery.status) && Boolean(delivery.expectedDate) && delivery.expectedDate < localToday();
}

function excuseWasOnTime(delivery) {
  const excuseDate = delivery.delay?.excuseDate;
  return Boolean(excuseDate && delivery.expectedDate && excuseDate < delivery.expectedDate);
}

function isManager(actorId) {
  return demoAccounts.find((entry) => entry.id === actorId)?.roleId === "manager";
}

// The manager can act on any order. A representative can act only on their own.
function canWorkOn(delivery, actorId) {
  return isManager(actorId) || delivery.representativeId === actorId;
}

function text(value) {
  return String(value || "").trim();
}

function fail(reason) {
  return { ok: false, reason };
}

function save(data, value) {
  return saveWorkflowData(data) ? { ok: true, value } : fail("storage-unavailable");
}

// Every change is written twice: on the order (its timeline) and in the company activity history.
function addHistory(data, delivery, actorId, note) {
  delivery.history ||= [];
  delivery.history.push({ status: delivery.status, note, actorId, at: new Date().toISOString() });
  data.activityHistory.unshift({
    id: createId("activity"), actorId, action: `${delivery.deliveryNumber}: ${note}`,
    deliveryOrderId: delivery.id, tenderId: delivery.tenderId, createdAt: new Date().toISOString()
  });
}

/* ---------- create, assign, move ---------- */

// Step 1: the manager confirms the goods are ready. Stock is reserved, not deducted.
function createDeliveryOrder(fields, actorId) {
  const data = getDeliveryData();
  if (!isManager(actorId)) return fail("manager-only");
  if (fields.operationKey && data.deliveryOrders.some((entry) => entry.operationKey === fields.operationKey)) return fail("duplicate");
  const option = getDeliveryOptions(data).find((entry) => entry.item.id === fields.itemId && entry.component.id === fields.componentId);
  if (!option) return fail("not-deliverable");
  const quantity = Number(fields.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > option.maxQuantity) return fail("invalid-quantity");
  if (!fields.expectedDate || fields.expectedDate < localToday()) return fail("invalid-expected-date");

  const delivery = {
    id: createId("delivery-order"), deliveryNumber: nextNumber("DEL", data.deliveryOrders, "deliveryNumber"),
    itemId: option.item.id, componentId: option.component.id, tenderId: option.tender.id, purchaseOrderId: option.order.id,
    organization: option.tender.organization, quantity, expectedDate: fields.expectedDate, actualDate: "",
    representativeId: "", status: "ready", operationKey: fields.operationKey || "", history: []
  };
  data.deliveryOrders.unshift(delivery);
  option.item.reservedQuantity += quantity;
  refreshItem(option.item);
  addHistory(data, delivery, actorId, `Goods ready, ${quantity} reserved`);
  return save(data, delivery);
}

function assignRepresentative(deliveryId, representativeId, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!isManager(actorId)) return fail("manager-only");
  if (!delivery || !["ready", "assigned"].includes(delivery.status)) return fail("wrong-status");
  const representative = getRepresentatives(data).find((entry) => entry.id === representativeId);
  if (!representative || representative.status !== "available") return fail("representative-unavailable");
  delivery.representativeId = representativeId;
  delivery.goodsReceivedAt = "";
  delivery.status = "assigned";
  addHistory(data, delivery, actorId, `Assigned to ${representative.name}`);
  return save(data, delivery);
}

function receiveGoods(deliveryId, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!delivery || delivery.status !== "assigned" || delivery.goodsReceivedAt) return fail("wrong-status");
  if (!canWorkOn(delivery, actorId)) return fail("not-yours");
  if (!getDocument(data, delivery.id, "permit") || !getDocument(data, delivery.id, "supply-order")) return fail("documents-missing");
  delivery.goodsReceivedAt = new Date().toISOString();
  addHistory(data, delivery, actorId, "Representative received the goods");
  return save(data, delivery);
}

function startTransit(deliveryId, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!delivery || delivery.status !== "assigned") return fail("wrong-status");
  if (!canWorkOn(delivery, actorId)) return fail("not-yours");
  if (!delivery.goodsReceivedAt) return fail("goods-not-received");
  delivery.status = "in-transit";
  addHistory(data, delivery, actorId, "Left for the organization");
  return save(data, delivery);
}

function resumeDelivery(deliveryId, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!delivery || delivery.status !== "delayed") return fail("wrong-status");
  if (!canWorkOn(delivery, actorId)) return fail("not-yours");
  delivery.status = delivery.statusBeforeDelay;
  addHistory(data, delivery, actorId, "Resumed after delay");
  return save(data, delivery);
}

function cancelDelivery(deliveryId, reason, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!isManager(actorId)) return fail("manager-only");
  if (!delivery || !openStatuses.includes(delivery.status)) return fail("wrong-status");
  if (!text(reason)) return fail("required-fields");
  const item = getInventoryItem(data, delivery.itemId);
  item.reservedQuantity -= delivery.quantity;
  refreshItem(item);
  delivery.status = "cancelled";
  addHistory(data, delivery, actorId, `Cancelled: ${text(reason)}`);
  return save(data, delivery);
}

/* ---------- documents ---------- */

// Used for the delivery permit and the supply order. Saving again updates the same document.
function saveDocument(deliveryId, type, fields, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!isManager(actorId)) return fail("manager-only");
  if (!delivery || !["permit", "supply-order"].includes(type)) return fail("wrong-status");
  if (!["ready", "assigned"].includes(delivery.status)) return fail("wrong-status");
  if (!fields.documentDate) return fail("required-fields");
  let record = getDocument(data, deliveryId, type);
  if (!record) {
    const prefix = type === "permit" ? "PMT" : "SUP";
    const sameType = data.deliveryDocuments.filter((entry) => entry.type === type);
    record = { id: createId("delivery-document"), number: nextNumber(prefix, sameType, "number"), type, deliveryOrderId: delivery.id };
    data.deliveryDocuments.push(record);
  }
  record.documentDate = fields.documentDate;
  record.notes = text(fields.notes);
  record.preparedById = actorId;
  addHistory(data, delivery, actorId, `Prepared ${type === "permit" ? "delivery permit" : "supply order"} ${record.number}`);
  return save(data, record);
}

/* ---------- confirmation: the only place delivery stock is deducted ---------- */

function confirmDelivery(deliveryId, fields, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!delivery || getStage(delivery) !== "in-transit" || delivery.stockMovementId) return fail("wrong-status");
  if (!canWorkOn(delivery, actorId)) return fail("not-yours");

  const accepted = Number(fields.acceptedQuantity);
  const rejected = Number(fields.returnedQuantity);
  const handedOver = accepted + rejected;
  if (![accepted, rejected].every((value) => Number.isInteger(value) && value >= 0) || handedOver < 1 || handedOver > delivery.quantity) return fail("invalid-quantity");
  if (!text(fields.recipientName) || !text(fields.proofReference)) return fail("required-fields");
  if (rejected > 0 && !text(fields.returnReason)) return fail("return-reason-required");
  const dispatched = delivery.history.find((entry) => entry.status === "in-transit");
  const dispatchDate = dispatched ? new Date(dispatched.at).toLocaleDateString("en-CA") : "";
  if (!fields.actualDate || fields.actualDate > localToday() || fields.actualDate < dispatchDate) return fail("invalid-date");

  const item = getInventoryItem(data, delivery.itemId);
  // Release the whole reservation, then deduct only what was handed over.
  item.reservedQuantity -= delivery.quantity;
  item.currentQuantity -= handedOver;
  const movement = addMovement(data, item, {
    direction: "out", movementType: "customer-delivery", quantity: handedOver, movementDate: fields.actualDate,
    reason: "Recipient confirmed receipt.", relatedDocument: delivery.deliveryNumber, actorId,
    componentId: delivery.componentId, tenderId: delivery.tenderId, purchaseOrderId: delivery.purchaseOrderId, deliveryOrderId: delivery.id
  });

  Object.assign(delivery, {
    stockMovementId: movement.id, actualDate: fields.actualDate, deliveryDate: fields.actualDate,
    deliveredQuantity: handedOver, acceptedQuantity: accepted,
    status: accepted === delivery.quantity ? "delivered" : accepted === 0 ? "returned" : "partially-delivered"
  });

  const confirmations = data.deliveryDocuments.filter((entry) => entry.type === "confirmation");
  data.deliveryDocuments.push({
    id: createId("delivery-document"), number: nextNumber("CNF", confirmations, "number"), type: "confirmation",
    deliveryOrderId: delivery.id, documentDate: fields.actualDate, recipientName: text(fields.recipientName),
    proofReference: text(fields.proofReference), attachmentNames: fields.attachmentNames || [],
    acceptedQuantity: accepted, returnedQuantity: rejected, notes: text(fields.notes), preparedById: actorId
  });

  // Rejected units use the same return steps as Phase 4: collect, quarantine, inspect.
  if (rejected > 0) {
    data.inventoryReturns.unshift({
      id: createId("inventory-return"), returnNumber: nextNumber("RET", data.inventoryReturns, "returnNumber"),
      itemId: item.id, componentId: delivery.componentId, tenderId: delivery.tenderId, deliveryOrderId: delivery.id,
      quantity: rejected, reportedDate: fields.actualDate, receivedDate: "", reason: text(fields.returnReason),
      condition: "inspection-pending", status: "awaiting-receipt", supportFollowUpRequired: true,
      supportFollowUpStatus: "manager-follow-up-required", supportNotes: "", createdById: actorId
    });
  }
  addHistory(data, delivery, actorId, `Receipt confirmed: ${accepted} accepted, ${rejected} returned`);
  return save(data, delivery);
}

function markReturnCollected(returnId, actorId) {
  const data = getDeliveryData();
  const record = data.inventoryReturns.find((entry) => entry.id === returnId);
  const delivery = record && getDelivery(data, record.deliveryOrderId);
  if (!record || !delivery || record.status !== "awaiting-receipt" || record.collectedAt) return fail("wrong-status");
  if (!canWorkOn(delivery, actorId)) return fail("not-yours");
  record.collectedAt = new Date().toISOString();
  record.collectedById = actorId;
  addHistory(data, delivery, actorId, `Collected return ${record.returnNumber}`);
  return save(data, record);
}

/* ---------- delays and penalties ---------- */

function recordDelay(deliveryId, fields, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!delivery || delivery.status === "cancelled") return fail("wrong-status");
  if (!canWorkOn(delivery, actorId)) return fail("not-yours");
  if (!text(fields.reason)) return fail("required-fields");
  const today = localToday();
  if ([fields.notificationDate, fields.excuseDate].some((date) => date && date > today)) return fail("invalid-date");

  delivery.delay = {
    ...delivery.delay,
    reason: text(fields.reason), notificationDate: fields.notificationDate || "", excuseDate: fields.excuseDate || ""
  };
  delivery.delay.penaltyStatus ||= "not-assessed";
  if (openStatuses.includes(delivery.status) && delivery.status !== "delayed") {
    delivery.statusBeforeDelay = delivery.status;
    delivery.status = "delayed";
  }
  addHistory(data, delivery, actorId, `Delay recorded: ${delivery.delay.reason}`);
  return save(data, delivery);
}

// The amount is typed by the manager. The system never calculates a penalty.
function recordPenalty(deliveryId, fields, actorId) {
  const data = getDeliveryData();
  const delivery = getDelivery(data, deliveryId);
  if (!isManager(actorId)) return fail("manager-only");
  if (!delivery?.delay) return fail("delay-required");
  if (!penaltyStatusLabels[fields.penaltyStatus]) return fail("required-fields");
  const amountText = text(fields.penaltyAmount);
  if (amountText && (fields.penaltyStatus !== "imposed" || !(Number(amountText) > 0))) return fail("invalid-penalty");
  delivery.delay.penaltyStatus = fields.penaltyStatus;
  delivery.delay.penaltyAmount = amountText ? Number(amountText) : "";
  delivery.delay.penaltyEnteredById = actorId;
  addHistory(data, delivery, actorId, `Penalty status: ${penaltyStatusLabels[fields.penaltyStatus]}`);
  return save(data, delivery);
}

/* ---------- representatives and external shipments ---------- */

function setRepresentativeStatus(representativeId, status, actorId) {
  const data = getDeliveryData();
  if (!isManager(actorId)) return fail("manager-only");
  data.representativeStatus[representativeId] = status === "unavailable" ? "unavailable" : "available";
  return save(data, data.representativeStatus[representativeId]);
}

function saveShipment(shipmentId, fields, actorId) {
  const data = getDeliveryData();
  if (!isManager(actorId)) return fail("manager-only");
  const reference = text(fields.reference);
  if (!reference || !shipmentStatusLabels[fields.shipmentStatus] || !customsStatusLabels[fields.customsStatus]) return fail("required-fields");
  if (data.externalShipments.some((entry) => entry.id !== shipmentId && entry.reference.toLowerCase() === reference.toLowerCase())) return fail("duplicate");
  let shipment = data.externalShipments.find((entry) => entry.id === shipmentId);
  if (!shipment) {
    shipment = { id: createId("shipment"), followUps: [] };
    data.externalShipments.unshift(shipment);
  }
  Object.assign(shipment, {
    reference, description: text(fields.description), deliveryOrderId: fields.deliveryOrderId || "",
    shipmentStatus: fields.shipmentStatus, customsStatus: fields.customsStatus, managerId: actorId
  });
  if (text(fields.followUp)) shipment.followUps.unshift({ date: localToday(), note: text(fields.followUp), actorId });
  data.activityHistory.unshift({ id: createId("activity"), actorId, action: `Updated external shipment ${reference}`, createdAt: new Date().toISOString() });
  return save(data, shipment);
}

// Summary used by the tender link and, in Phase 6, by sales invoicing.
function getDeliverySummary(data, delivery) {
  return {
    component: getComponent(data, delivery.componentId),
    tender: getTender(data, delivery.tenderId),
    item: getInventoryItem(data, delivery.itemId),
    purchaseOrder: data.purchaseOrders.find((entry) => entry.id === delivery.purchaseOrderId),
    // Accepted units minus any returned later: the quantity that can be invoiced.
    netAccepted: delivery.stockMovementId || delivery.status === "delivered" ? getNetAccepted(data, delivery) : 0,
    tenderNetDelivered: getNetDelivered(data, delivery.componentId, delivery.tenderId)
  };
}

function getNetAccepted(data, delivery) {
  let quantity = Number(delivery.deliveredQuantity ?? delivery.quantity);
  for (const record of data.inventoryReturns) {
    if (record.deliveryOrderId === delivery.id) quantity -= Number(record.quantity);
  }
  return quantity;
}

Object.assign(window.ERP, { openStatuses, getDeliveryData, getDelivery, getDocument, getRepresentatives, getRepresentativeName, getStage, isOverdue, excuseWasOnTime, createDeliveryOrder, assignRepresentative, receiveGoods, startTransit, resumeDelivery, cancelDelivery, saveDocument, confirmDelivery, markReturnCollected, recordDelay, recordPenalty, setRepresentativeStatus, saveShipment, getDeliverySummary });
})();
