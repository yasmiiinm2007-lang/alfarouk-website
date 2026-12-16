// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { demoAccounts } = window.ESTS;
const { getComponent, getTender, getWorkflowData, saveWorkflowData } = window.ESTS;
const { createId, localToday } = window.ESTS;

const INVENTORY_COLLECTIONS = ["inventoryItems", "stockMovements", "deliveryOrders", "inventoryReturns", "damagedProducts", "factoryReturns", "stockAudits"];

function ensureInventoryCollections(data) {
  let changed = false;
  for (const name of INVENTORY_COLLECTIONS) {
    if (!Array.isArray(data[name])) { data[name] = []; changed = true; }
  }
  return changed;
}

function availableFor(item) {
  return Math.max(0, Number(item.currentQuantity || 0) - Number(item.reservedQuantity || 0) - Number(item.quarantinedQuantity || 0) - Number(item.damagedQuantity || 0));
}

function refreshItem(item) {
  item.availableQuantity = availableFor(item);
  item.stockStatus = item.availableQuantity <= 0 ? "out-of-stock" : item.availableQuantity <= Number(item.minimumStock || 0) ? "low-stock" : "in-stock";
  if (Number(item.quarantinedQuantity || 0) > 0 && item.availableQuantity === 0) item.condition = "inspection-pending";
  else if (Number(item.damagedQuantity || 0) > 0 && item.availableQuantity === 0) item.condition = "defective";
  else if (Number(item.damagedQuantity || 0) > 0 || Number(item.quarantinedQuantity || 0) > 0) item.condition = "mixed";
  else item.condition = "good";
  return item;
}

function getInventoryData() {
  const data = getWorkflowData();
  let changed = ensureInventoryCollections(data);
  for (const item of data.inventoryItems) {
    const before = [item.availableQuantity, item.stockStatus, item.condition].join("|");
    refreshItem(item);
    if (before !== [item.availableQuantity, item.stockStatus, item.condition].join("|")) changed = true;
  }
  if (changed) saveWorkflowData(data);
  return data;
}

function getInventoryItem(data, itemId) {
  return data.inventoryItems.find((item) => item.id === itemId) || null;
}

// One product can serve components from several tenders, so it keeps a list of component IDs.
function getComponentIds(item) {
  if (item.componentIds) return item.componentIds;
  return item.componentId ? [item.componentId] : [];
}

function getInventoryItemForComponent(data, componentId) {
  return data.inventoryItems.find((item) => getComponentIds(item).includes(componentId)) || null;
}

function sameText(first, second) {
  return String(first).trim().toLowerCase() === String(second).trim().toLowerCase();
}

// Units that really left the warehouse. Orders saved in Phase 4 have no deliveredQuantity field.
function getDeliveredQuantity(delivery) {
  return Number(delivery.deliveredQuantity ?? (delivery.status === "delivered" ? delivery.quantity : 0));
}

// Delivered minus returned, for one tender component.
function getNetDelivered(data, componentId, tenderId) {
  let total = 0;
  for (const delivery of data.deliveryOrders || []) {
    if (delivery.componentId !== componentId || delivery.tenderId !== tenderId) continue;
    total += getDeliveredQuantity(delivery);
    for (const record of data.inventoryReturns || []) {
      if (record.deliveryOrderId === delivery.id) total -= Number(record.quantity);
    }
  }
  return total;
}

// Units already promised to delivery orders that are not confirmed yet.
function getOpenQuantity(data, componentId, tenderId) {
  return (data.deliveryOrders || [])
    .filter((entry) => entry.componentId === componentId && entry.tenderId === tenderId && ["ready", "assigned", "in-transit", "delayed"].includes(entry.status))
    .reduce((total, entry) => total + Number(entry.quantity), 0);
}

// Every product that can be delivered now: awarded tender + supply order + stock + quantity still required.
function getDeliveryOptions(data) {
  const options = [];
  for (const item of data.inventoryItems) {
    for (const componentId of getComponentIds(item)) {
      const component = getComponent(data, componentId);
      const tender = component && getTender(data, component.tenderId);
      if (!tender || tender.status !== "awarded") continue;
      const order = data.supplyOrders.find((entry) => entry.tenderId === tender.id);
      if (!order) continue;
      const remaining = Number(component.requiredQuantity) - getNetDelivered(data, component.id, tender.id) - getOpenQuantity(data, component.id, tender.id);
      const maxQuantity = Math.min(remaining, item.availableQuantity);
      if (maxQuantity > 0) options.push({ item, component, tender, order, maxQuantity });
    }
  }
  return options;
}

// The factory that last sold us this component (used when a defect is found later).
function findSupplierPurchase(data, componentId) {
  return data.purchases.find((entry) => entry.componentId === componentId) || null;
}

function saveResult(data, value) {
  return saveWorkflowData(data) ? { ok: true, value } : { ok: false, reason: "storage-unavailable" };
}

function activity(data, actorId, action, links = {}) {
  data.activityHistory ||= [];
  data.activityHistory.unshift({ id: createId("activity"), actorId, action, ...links, createdAt: new Date().toISOString() });
}

function nextNumber(prefix, rows, property) {
  return `${prefix}-DEMO-${String(rows.length + 1).padStart(3, "0")}`;
}

function addMovement(data, item, fields) {
  const movement = {
    id: createId("stock-movement"),
    itemId: item.id,
    productNumber: item.productNumber,
    componentId: fields.componentId || item.componentId || "",
    tenderId: fields.tenderId || "",
    purchaseRequestId: fields.purchaseRequestId || "",
    purchaseId: fields.purchaseId || "",
    supplierId: fields.supplierId || "",
    supplyOrderId: fields.supplyOrderId || "",
    purchaseInvoiceId: fields.purchaseInvoiceId || "",
    deliveryOrderId: fields.deliveryOrderId || "",
    returnId: fields.returnId || "",
    damagedProductId: fields.damagedProductId || "",
    auditId: fields.auditId || "",
    direction: fields.direction,
    movementType: fields.movementType,
    itemName: fields.itemName || item?.name || "",
    quantity: Number(fields.quantity),
    price: Number(fields.price ?? item?.unitPrice ?? 0),
    movementDate: fields.movementDate,
    reason: fields.reason.trim(),
    relatedDocument: fields.relatedDocument.trim(),
    actorId: fields.actorId,
    operationKey: fields.operationKey || "",
    createdAt: new Date().toISOString()
  };
  data.stockMovements.unshift(movement);
  refreshItem(item);
  activity(data, fields.actorId, `${fields.movementType.replaceAll("-", " ")} · ${item.productNumber} · ${movement.quantity}`, {
    componentId: movement.componentId, tenderId: movement.tenderId, supplyOrderId: movement.supplyOrderId,
    invoiceId: movement.purchaseInvoiceId, deliveryOrderId: movement.deliveryOrderId, returnId: movement.returnId,
    stockMovementId: movement.id
  });
  return movement;
}

function ensureItemForComponent(data, componentId, fields = {}) {
  const component = getComponent(data, componentId);
  if (!component) return null;
  // Reuse a product that is already linked, or that has the same name, specification, and unit.
  let item = getInventoryItemForComponent(data, componentId)
    || data.inventoryItems.find((entry) => sameText(entry.name, component.name) && sameText(entry.modelSpec, component.modelSpec) && sameText(entry.unit, component.unit));
  if (item) {
    item.componentIds = Array.from(new Set([...getComponentIds(item), componentId]));
    item.componentId ||= componentId;
    return item;
  }
  item = {
    id: createId("inventory-item"),
    productNumber: nextNumber("SKU", data.inventoryItems, "productNumber"),
    componentId,
    componentIds: [componentId],
    name: component.name,
    modelSpec: component.modelSpec,
    category: fields.category?.trim() || "Electronics",
    unit: component.unit,
    currentQuantity: 0,
    availableQuantity: 0,
    reservedQuantity: 0,
    quarantinedQuantity: 0,
    damagedQuantity: 0,
    minimumStock: Number(fields.minimumStock || 0),
    condition: "good",
    tenderIds: [component.tenderId],
    createdAt: new Date().toISOString()
  };
  refreshItem(item);
  data.inventoryItems.unshift(item);
  return item;
}

function createDamagedRecord(data, item, fields) {
  const record = {
    id: createId("damaged-product"),
    damageNumber: nextNumber("DMG", data.damagedProducts, "damageNumber"),
    itemId: item.id,
    componentId: item.componentId || "",
    tenderId: fields.tenderId || "",
    purchaseId: fields.purchaseId || "",
    purchaseInvoiceId: fields.purchaseInvoiceId || "",
    returnId: fields.returnId || "",
    supplierId: fields.supplierId || "",
    itemName: fields.itemName || item?.name || "",
    quantity: Number(fields.quantity),
    price: Number(fields.price ?? item?.unitPrice ?? 0),
    returnedQuantity: 0,
    identifiedDate: fields.identifiedDate || fields.movementDate,
    conditionNotes: fields.conditionNotes?.trim() || fields.reason?.trim() || "Defective condition recorded during inspection.",
    status: "damaged-in-warehouse"
  };
  data.damagedProducts.unshift(record);
  return record;
}

// Stock is counted in whole units.
function validateQuantity(quantity) {
  return Number.isInteger(Number(quantity)) && Number(quantity) > 0;
}

function isWholeFromZero(value, maximum) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= maximum;
}

// Dates are "YYYY-MM-DD" text, so they can be compared directly. Future dates are rejected.
function validateDate(date, earliest = "") {
  return Boolean(date) && date <= localToday() && (!earliest || date >= earliest);
}

function productFieldsAreValid(fields) {
  const hasText = [fields.name, fields.modelSpec, fields.category, fields.unit].every((value) => String(value || "").trim());
  return hasText && isWholeFromZero(fields.minimumStock || 0, Number.MAX_SAFE_INTEGER);
}

function createInventoryItem(fields, actorId) {
  const data = getInventoryData();
  if (!productFieldsAreValid(fields)) return { ok: false, reason: "required-fields" };
  const name = fields.name.trim();
  const modelSpec = fields.modelSpec.trim();
  const duplicate = data.inventoryItems.some((item) => item.name.toLowerCase() === name.toLowerCase() && item.modelSpec.toLowerCase() === modelSpec.toLowerCase());
  if (duplicate) return { ok: false, reason: "duplicate-item" };
  const item = {
    id: createId("inventory-item"), productNumber: nextNumber("SKU", data.inventoryItems, "productNumber"), componentId: "",
    name, modelSpec, category: fields.category.trim(), unit: fields.unit.trim(), currentQuantity: 0, availableQuantity: 0,
    reservedQuantity: 0, quarantinedQuantity: 0, damagedQuantity: 0, minimumStock: Number(fields.minimumStock || 0),
    condition: "good", tenderIds: [], createdAt: new Date().toISOString()
  };
  data.inventoryItems.unshift(item);
  activity(data, actorId, `Created inventory item ${item.productNumber}`, { inventoryItemId: item.id });
  return saveResult(data, item);
}

function updateInventoryItem(itemId, fields, actorId) {
  const data = getInventoryData();
  const item = getInventoryItem(data, itemId);
  if (!item) return { ok: false, reason: "item-not-found" };
  if (!productFieldsAreValid(fields)) return { ok: false, reason: "required-fields" };
  const duplicate = data.inventoryItems.some((other) => other.id !== itemId && other.name.toLowerCase() === fields.name.trim().toLowerCase() && other.modelSpec.toLowerCase() === fields.modelSpec.trim().toLowerCase());
  if (duplicate) return { ok: false, reason: "duplicate-item" };
  Object.assign(item, { name: fields.name.trim(), modelSpec: fields.modelSpec.trim(), category: fields.category.trim(), unit: fields.unit.trim(), minimumStock: Number(fields.minimumStock || 0) });
  activity(data, actorId, `Updated inventory item ${item.productNumber}`, { inventoryItemId: item.id, componentId: item.componentId });
  return saveResult(data, refreshItem(item));
}

function receivePurchasedComponents(purchaseId, fields, actorId) {
  const data = getInventoryData();
  const purchase = data.purchases.find((entry) => entry.id === purchaseId);
  if (!purchase) return { ok: false, reason: "purchase-not-found" };
  if (purchase.inventoryReceiptMovementId || data.stockMovements.some((movement) => movement.purchaseId === purchaseId)) return { ok: false, reason: "purchase-already-received" };
  if (purchase.status !== "handed-over" || purchase.warehouseHandoverStatus !== "handed-over") return { ok: false, reason: "warehouse-handover-required" };
  const quantity = Number(purchase.quantity);
  const defective = Number(fields.defectiveQuantity || 0);
  if (!validateQuantity(quantity) || !isWholeFromZero(defective, quantity)) return { ok: false, reason: "invalid-defective-quantity" };
  if (!validateDate(fields.movementDate, purchase.purchasedAt?.slice(0, 10))) return { ok: false, reason: "invalid-date" };
  const item = ensureItemForComponent(data, purchase.componentId, fields);
  if (!item) return { ok: false, reason: "component-not-found" };
  const invoice = data.purchaseInvoices.find((entry) => entry.id === purchase.purchaseInvoiceId);
  const links = {
    movementDate: fields.movementDate, actorId, relatedDocument: invoice?.invoiceNumber || purchase.id,
    componentId: purchase.componentId, tenderId: purchase.tenderId, purchaseRequestId: purchase.purchaseRequestId,
    supplierId: purchase.supplierId, supplyOrderId: purchase.supplyOrderId, purchaseInvoiceId: purchase.purchaseInvoiceId,
    purchaseId: purchase.id
  };
  item.tenderIds = Array.from(new Set([...(item.tenderIds || []), purchase.tenderId]));

  let movement = null;
  const usable = quantity - defective;
  if (usable > 0) {
    item.currentQuantity += usable;
    movement = addMovement(data, item, { ...links, direction: "in", movementType: "purchase-receipt", quantity: usable,
      reason: fields.reason?.trim() || "Purchased components received from representative handover." });
  }
  // Defective units still enter the warehouse, but they are never available.
  if (defective > 0) {
    item.currentQuantity += defective;
    item.damagedQuantity += defective;
    const damaged = createDamagedRecord(data, item, { ...links, quantity: defective, identifiedDate: fields.movementDate,
      conditionNotes: fields.reason?.trim() || "Found defective when received from the factory." });
    const defectiveMovement = addMovement(data, item, { ...links, direction: "in", movementType: "factory-defective", quantity: defective,
      reason: damaged.conditionNotes, damagedProductId: damaged.id });
    movement ||= defectiveMovement;
  }

  purchase.inventoryReceiptMovementId = movement.id;
  purchase.inventoryReceivedAt = new Date().toISOString();
  if (invoice) {
    invoice.receivedQuantity = quantity;
    invoice.defectiveQuantity = defective;
  }
  return saveResult(data, { item, movement });
}

function recordFactoryStockIn(itemId, fields, actorId) {
  const data = getInventoryData();
  const item = getInventoryItem(data, itemId);
  if (!item) return { ok: false, reason: "item-not-found" };
  if (!validateQuantity(fields.quantity)) return { ok: false, reason: "invalid-quantity" };
  if (!fields.relatedDocument.trim()) return { ok: false, reason: "document-required" };
  if (!validateDate(fields.movementDate)) return { ok: false, reason: "invalid-date" };
  if (!data.suppliers.some((entry) => entry.id === fields.supplierId)) return { ok: false, reason: "supplier-not-found" };
  const duplicate = data.stockMovements.some((movement) => movement.itemId === item.id && movement.movementType === "factory-replacement" && movement.relatedDocument.toLowerCase() === fields.relatedDocument.trim().toLowerCase());
  if (duplicate) return { ok: false, reason: "duplicate-movement" };
  const quantity = Number(fields.quantity);
  item.currentQuantity += quantity;
  let damagedProduct = null;
  if (fields.condition === "defective") {
    item.damagedQuantity += quantity;
    damagedProduct = createDamagedRecord(data, item, { ...fields, quantity, identifiedDate: fields.movementDate, reason: fields.reason, conditionNotes: fields.reason });
  }
  const movement = addMovement(data, item, {
    direction: "in", movementType: "factory-replacement", quantity, movementDate: fields.movementDate,
    reason: fields.reason, relatedDocument: fields.relatedDocument, actorId,
    componentId: item.componentId, tenderId: fields.tenderId, supplierId: fields.supplierId,
    damagedProductId: damagedProduct?.id || ""
  });
  return saveResult(data, { item, movement, damagedProduct });
}

function createCustomerReturn(fields, actorId) {
  const data = getInventoryData();
  if (fields.operationKey && data.inventoryReturns.some((entry) => entry.operationKey === fields.operationKey)) return { ok: false, reason: "duplicate-movement" };
  const delivery = data.deliveryOrders.find((entry) => entry.id === fields.deliveryOrderId);
  const item = delivery && getInventoryItem(data, delivery.itemId);
  if (!delivery || !item) return { ok: false, reason: "delivery-not-found" };
  const quantity = Number(fields.quantity);
  if (!validateQuantity(quantity)) return { ok: false, reason: "invalid-quantity" };
  const actor = demoAccounts.find((entry) => entry.id === actorId);
  if (actor?.roleId === "representative" && delivery.representativeId !== actorId) return { ok: false, reason: "not-your-delivery" };
  if (!validateDate(fields.reportedDate, delivery.deliveryDate)) return { ok: false, reason: "invalid-date" };
  if (!String(fields.reason || "").trim()) return { ok: false, reason: "required-fields" };
  const alreadyReturned = data.inventoryReturns.filter((entry) => entry.deliveryOrderId === delivery.id).reduce((sum, entry) => sum + Number(entry.quantity), 0);
  if (quantity > getDeliveredQuantity(delivery) - alreadyReturned) return { ok: false, reason: "return-quantity-exceeded" };
  const record = {
    id: createId("inventory-return"), returnNumber: nextNumber("RET", data.inventoryReturns, "returnNumber"),
    itemId: item.id, componentId: item.componentId || "", tenderId: delivery.tenderId, deliveryOrderId: delivery.id,
    quantity, reportedDate: fields.reportedDate, receivedDate: "", reason: fields.reason.trim(),
    condition: "inspection-pending", status: "awaiting-receipt", supportFollowUpRequired: true,
    supportFollowUpStatus: "manager-follow-up-required", supportNotes: "", receivedMovementId: "", damagedProductId: "", createdById: actorId
  };
  record.operationKey = fields.operationKey || "";
  data.inventoryReturns.unshift(record);
  if (alreadyReturned + quantity === getDeliveredQuantity(delivery) && ["delivered", "partially-delivered"].includes(delivery.status)) {
    delivery.status = "returned";
    delivery.history?.push({ status: "returned", note: `All units returned (${record.returnNumber})`, actorId, at: new Date().toISOString() });
  }
  activity(data, actorId, `Logged external return ${record.returnNumber}`, { inventoryItemId: item.id, returnId: record.id, deliveryOrderId: delivery.id, tenderId: delivery.tenderId });
  return saveResult(data, record);
}

function receiveCustomerReturn(returnId, fields, actorId) {
  const data = getInventoryData();
  const record = data.inventoryReturns.find((entry) => entry.id === returnId);
  if (!record || record.status !== "awaiting-receipt") return { ok: false, reason: "return-not-awaiting-receipt" };
  const item = getInventoryItem(data, record.itemId);
  if (!item) return { ok: false, reason: "item-not-found" };
  if (!validateDate(fields.movementDate, record.reportedDate)) return { ok: false, reason: "invalid-date" };
  item.currentQuantity += Number(record.quantity);
  item.quarantinedQuantity += Number(record.quantity);
  record.receivedDate = fields.movementDate;
  record.status = "pending-inspection";
  const movement = addMovement(data, item, {
    direction: "in", movementType: "customer-return", quantity: record.quantity, movementDate: fields.movementDate,
    reason: fields.reason || "Returned goods held in quarantine until inspection.", relatedDocument: record.returnNumber,
    actorId, componentId: record.componentId, tenderId: record.tenderId, deliveryOrderId: record.deliveryOrderId, returnId: record.id
  });
  record.receivedMovementId = movement.id;
  return saveResult(data, { item, record, movement });
}

// One inspection can split a return: some units usable, the rest defective.
function inspectCustomerReturn(returnId, fields, actorId) {
  const data = getInventoryData();
  const record = data.inventoryReturns.find((entry) => entry.id === returnId && entry.status === "pending-inspection");
  if (!record) return { ok: false, reason: "return-not-pending-inspection" };
  const item = getInventoryItem(data, record.itemId);
  const quantity = Number(record.quantity);
  if (!item || item.quarantinedQuantity < quantity) return { ok: false, reason: "invalid-stock-state" };
  if (!isWholeFromZero(fields.defectiveQuantity, quantity)) return { ok: false, reason: "invalid-defective-quantity" };
  if (!validateDate(fields.inspectionDate, record.receivedDate)) return { ok: false, reason: "invalid-date" };
  const notes = String(fields.notes || "").trim();
  if (!notes) return { ok: false, reason: "required-fields" };
  const defective = Number(fields.defectiveQuantity);
  const usable = quantity - defective;

  item.quarantinedQuantity -= quantity;
  record.usableQuantity = usable;
  record.defectiveQuantity = defective;
  record.inspectionDate = fields.inspectionDate;
  record.inspectionNotes = notes;
  record.condition = defective === 0 ? "usable" : usable === 0 ? "defective" : "mixed";
  record.status = `inspected-${record.condition}`;

  const links = {
    direction: "transfer", movementDate: fields.inspectionDate, reason: notes, relatedDocument: record.returnNumber,
    actorId, componentId: record.componentId, tenderId: record.tenderId, deliveryOrderId: record.deliveryOrderId, returnId: record.id
  };
  if (usable > 0) addMovement(data, item, { ...links, movementType: "inspection-released", quantity: usable });
  if (defective > 0) {
    item.damagedQuantity += defective;
    const purchase = findSupplierPurchase(data, record.componentId);
    const damaged = createDamagedRecord(data, item, {
      quantity: defective, identifiedDate: fields.inspectionDate, conditionNotes: notes, tenderId: record.tenderId, returnId: record.id,
      supplierId: purchase?.supplierId, purchaseId: purchase?.id, purchaseInvoiceId: purchase?.purchaseInvoiceId
    });
    record.damagedProductId = damaged.id;
    addMovement(data, item, { ...links, movementType: "inspection-defective", quantity: defective, damagedProductId: damaged.id });
  }
  return saveResult(data, { item, record });
}

function updateReturnFollowUp(returnId, fields, actorId) {
  const data = getInventoryData();
  const record = data.inventoryReturns.find((entry) => entry.id === returnId);
  if (!record) return { ok: false, reason: "return-not-found" };
  record.supportFollowUpRequired = Boolean(fields.required);
  record.supportFollowUpStatus = fields.status;
  record.supportNotes = fields.notes.trim();
  record.followUpById = actorId;
  activity(data, actorId, `Updated support follow-up for ${record.returnNumber}`, { returnId: record.id, tenderId: record.tenderId, deliveryOrderId: record.deliveryOrderId });
  return saveResult(data, record);
}

function returnDamagedToFactory(damagedProductId, fields, actorId) {
  const data = getInventoryData();
  const damaged = data.damagedProducts.find((entry) => entry.id === damagedProductId);
  if (!damaged) return { ok: false, reason: "damaged-record-not-found" };
  const item = getInventoryItem(data, damaged.itemId);
  const supplier = data.suppliers.find((entry) => entry.id === fields.supplierId);
  const remaining = Number(damaged.quantity) - Number(damaged.returnedQuantity || 0);
  const quantity = Number(fields.quantity);
  if (!validateQuantity(quantity) || quantity > remaining || quantity > Number(item?.damagedQuantity || 0)) return { ok: false, reason: "invalid-damaged-quantity" };
  if (!supplier) return { ok: false, reason: "supplier-not-found" };
  if (!fields.relatedDocument.trim()) return { ok: false, reason: "document-required" };
  const duplicate = data.factoryReturns.some((entry) => entry.damagedProductId === damaged.id && entry.relatedDocument.toLowerCase() === fields.relatedDocument.trim().toLowerCase());
  if (duplicate) return { ok: false, reason: "duplicate-movement" };
  if (!validateDate(fields.movementDate, damaged.identifiedDate)) return { ok: false, reason: "invalid-date" };
  if (!String(fields.reason || "").trim()) return { ok: false, reason: "required-fields" };
  item.currentQuantity -= quantity;
  item.damagedQuantity -= quantity;
  damaged.returnedQuantity = Number(damaged.returnedQuantity || 0) + quantity;
  damaged.supplierId = supplier.id;
  damaged.status = damaged.returnedQuantity >= damaged.quantity ? "returned-to-factory" : "partially-returned-to-factory";
  const factoryReturn = {
    id: createId("factory-return"), returnNumber: nextNumber("FRET", data.factoryReturns, "returnNumber"),
    damagedProductId: damaged.id, itemId: item.id, componentId: item.componentId || "", supplierId: supplier.id,
    tenderId: damaged.tenderId || "", purchaseInvoiceId: damaged.purchaseInvoiceId || "", returnDate: fields.movementDate, quantity, relatedDocument: fields.relatedDocument.trim(), reason: fields.reason.trim(), actorId
  };
  data.factoryReturns.unshift(factoryReturn);
  const movement = addMovement(data, item, {
    direction: "out", movementType: "factory-return", quantity, movementDate: fields.movementDate,
    reason: fields.reason, relatedDocument: factoryReturn.relatedDocument, actorId, componentId: damaged.componentId,
    purchaseId: damaged.purchaseId, purchaseInvoiceId: damaged.purchaseInvoiceId, tenderId: damaged.tenderId, supplierId: supplier.id, damagedProductId: damaged.id, returnId: damaged.returnId
  });
  factoryReturn.stockMovementId = movement.id;
  const customerReturn = data.inventoryReturns.find((entry) => entry.id === damaged.returnId);
  if (customerReturn && damaged.status === "returned-to-factory" && customerReturn.status === "inspected-defective") {
    customerReturn.status = "returned-to-factory";
  }
  return saveResult(data, { item, damaged, factoryReturn, movement });
}

function recordStockAudit(fields, actorId) {
  const data = getInventoryData();
  const item = getInventoryItem(data, fields.itemId);
  const actualQuantity = Number(fields.actualQuantity);
  if (!item) return { ok: false, reason: "item-not-found" };
  if (!Number.isInteger(actualQuantity) || actualQuantity < 0) return { ok: false, reason: "invalid-count" };
  if (!validateDate(fields.auditDate)) return { ok: false, reason: "invalid-date" };
  // Only one unresolved count per product at a time.
  if (data.stockAudits.some((entry) => entry.itemId === item.id && entry.status === "pending-adjustment")) return { ok: false, reason: "duplicate-audit" };
  const recordedQuantity = Number(item.currentQuantity);
  const audit = {
    id: createId("stock-audit"), auditNumber: nextNumber("AUD", data.stockAudits, "auditNumber"),
    itemId: item.id, productNumber: item.productNumber, componentId: item.componentId || "", recordedQuantity,
    actualQuantity, difference: actualQuantity - recordedQuantity, auditDate: fields.auditDate,
    responsibleUserId: fields.responsibleUserId || actorId, notes: fields.notes.trim(), status: actualQuantity === recordedQuantity ? "matched" : "pending-adjustment"
  };
  data.stockAudits.unshift(audit);
  activity(data, actorId, `Recorded stock audit ${audit.auditNumber}`, { inventoryItemId: item.id, stockAuditId: audit.id, componentId: item.componentId });
  return saveResult(data, audit);
}

function applyStockAuditAdjustment(auditId, fields, actorId) {
  const data = getInventoryData();
  const audit = data.stockAudits.find((entry) => entry.id === auditId);
  if (!audit || audit.status !== "pending-adjustment") return { ok: false, reason: "audit-not-adjustable" };
  if (data.stockMovements.some((entry) => entry.auditId === audit.id)) return { ok: false, reason: "audit-adjustment-exists" };
  const item = getInventoryItem(data, audit.itemId);
  if (!item) return { ok: false, reason: "item-not-found" };
  if (!validateDate(fields.adjustmentDate, audit.auditDate)) return { ok: false, reason: "invalid-date" };
  if (!String(fields.reason || "").trim()) return { ok: false, reason: "required-fields" };
  // If stock moved after the count, the old count would erase that movement. Count again instead.
  if (Number(item.currentQuantity) !== Number(audit.recordedQuantity)) {
    audit.status = "outdated";
    saveWorkflowData(data);
    return { ok: false, reason: "audit-outdated" };
  }
  const protectedQuantity = Number(item.reservedQuantity || 0) + Number(item.quarantinedQuantity || 0) + Number(item.damagedQuantity || 0);
  if (Number(audit.actualQuantity) < protectedQuantity) return { ok: false, reason: "count-below-protected-stock" };
  const difference = Number(audit.difference);
  item.currentQuantity = Number(audit.actualQuantity);
  const movement = addMovement(data, item, {
    direction: difference > 0 ? "in" : "out", movementType: difference > 0 ? "audit-adjustment-in" : "audit-adjustment-out",
    quantity: Math.abs(difference), movementDate: fields.adjustmentDate, reason: fields.reason.trim() || `Traceable adjustment from audit ${audit.auditNumber}.`,
    relatedDocument: audit.auditNumber, actorId, componentId: item.componentId, auditId: audit.id
  });
  audit.status = "adjusted";
  audit.adjustedById = actorId;
  audit.adjustmentMovementId = movement.id;
  audit.adjustmentDate = fields.adjustmentDate;
  audit.adjustmentNotes = fields.reason.trim();
  return saveResult(data, { audit, item, movement });
}

Object.assign(window.ESTS, { refreshItem, getInventoryData, getInventoryItem, getComponentIds, getInventoryItemForComponent, getDeliveredQuantity, getNetDelivered, getDeliveryOptions, nextNumber, addMovement, createInventoryItem, updateInventoryItem, receivePurchasedComponents, recordFactoryStockIn, createCustomerReturn, receiveCustomerReturn, inspectCustomerReturn, updateReturnFollowUp, returnDamagedToFactory, recordStockAudit, applyStockAuditAdjustment });
})();
