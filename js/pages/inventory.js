// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};
const { demoAccounts } = window.ERP;
const { getComponent, getPurchaseRequest, getTender } = window.ERP;
const { createId, localToday: today } = window.ERP;
const { applyStockAuditAdjustment, createCustomerReturn, createInventoryItem, getComponentIds, getDeliveredQuantity, getInventoryData, getInventoryItem, inspectCustomerReturn, receiveCustomerReturn, receivePurchasedComponents, recordFactoryStockIn, recordStockAudit, returnDamagedToFactory, updateInventoryItem, updateReturnFollowUp } = window.ERP;
const { createElement, showConfirmDialog, showFormDialog } = window.ERP;
const { addPageHeader, dateLabel, makeButton, makePanel, makeStatusBadge, renderDataTable } = window.ERP;

const conditionLabels = { good: "Good", mixed: "Mixed condition", defective: "Defective", "inspection-pending": "Inspection pending" };
const stockStatusLabels = { "in-stock": "In stock", "low-stock": "Low stock", "out-of-stock": "Out of stock" };
const movementLabels = {
  "opening-balance": "Opening balance", "purchase-receipt": "Purchase receipt", "factory-defective": "Defective from factory", "factory-replacement": "Factory replacement",
  "customer-delivery": "Customer delivery", "customer-return": "Customer return", "inspection-released": "Inspection released",
  "inspection-defective": "Inspection marked defective", "factory-return": "Defective return to factory",
  "audit-adjustment-in": "Audit adjustment in", "audit-adjustment-out": "Audit adjustment out"
};
const returnStatusLabels = {
  "awaiting-receipt": "Awaiting receipt", "pending-inspection": "Pending inspection", "inspected-usable": "Inspected · usable",
  "inspected-defective": "Inspected · defective", "inspected-mixed": "Inspected · partly defective", "returned-to-factory": "Returned to factory"
};

function numberText(value) { return Number(value || 0).toLocaleString("en-US"); }
function actionGroup(buttons) {
  const group = createElement("div", "table-actions");
  for (const button of buttons) group.append(makeButton(button.label, button.onClick, button.style || "table-action", button.title || ""));
  return group;
}
function errorMessage(result) {
  const errors = {
    "storage-unavailable": "Browser storage could not save this change.", "item-not-found": "The inventory item was not found.",
    "purchase-not-found": "The purchase record was not found.", "warehouse-handover-required": "The representative must hand over this purchase to the warehouse first.",
    "purchase-already-received": "This purchase has already been received into inventory.", "component-not-found": "The linked tender component is missing.",
    "invalid-quantity": "Enter a quantity greater than zero.", "invalid-count": "Actual counted quantity must be a whole number zero or above.",
    "document-required": "Enter the related document reference.", "duplicate-movement": "A movement with this item and document reference already exists.",
    "insufficient-stock": "Available stock is lower than the requested quantity.", "return-quantity-exceeded": "The return quantity is greater than the quantity delivered and not already returned.",
    "delivery-not-found": "The delivery order could not be found.", "return-not-awaiting-receipt": "This return is not waiting for warehouse receipt.",
    "return-not-pending-inspection": "Receive this return before inspecting it.", "invalid-stock-state": "The item no longer has the expected quarantined quantity.",
    "damaged-record-not-found": "The damaged product record was not found.", "invalid-damaged-quantity": "The return quantity exceeds the damaged quantity still held.", "supplier-not-found": "Choose a registered demo factory or supplier.",
    "duplicate-audit": "This product already has a count waiting for review.", "audit-not-adjustable": "This audit does not need an adjustment.",
    "audit-adjustment-exists": "An adjustment has already been recorded for this audit.", "count-below-protected-stock": "Count is below the quantity reserved, quarantined, or marked damaged.",
    "required-fields": "Complete all required fields.",
    "invalid-date": "Check the date: it cannot be in the future or earlier than the record it follows.",
    "invalid-defective-quantity": "Defective quantity must be a whole number from 0 up to the received quantity.",
    "tender-not-deliverable": "Delivery needs an awarded tender with a supply order that requires this product.",
    "exceeds-required": "The quantity is more than the tender still requires.", "not-your-delivery": "You can only log returns for your own deliveries.",
    "audit-outdated": "Stock changed after this count. The audit is marked outdated; record a new count.", "duplicate-item": "A product with the same name and specification already exists."
  };
  return errors[result.reason] || "This inventory action could not be completed.";
}
function refresh(context) { renderInventoryPage(context); }
function showResult(result, { toast, context, success, onSuccess }) {
  if (!result.ok) {
    toast(errorMessage(result));
    if (result.reason === "audit-outdated") refresh(context);
    return false;
  }
  toast(success);
  onSuccess?.(result.value);
  if (context) refresh(context);
  return true;
}
function confirmFormMutation(message, action, { context, toast, success }) {
  showConfirmDialog(message, () => {
    document.querySelector("#workflowDialog")?.close();
    showResult(action(), { toast, context, success });
  }, "Confirm inventory movement");
  return false;
}
function badge(status, label = "") { return makeStatusBadge(status, label || movementLabels[status] || returnStatusLabels[status] || stockStatusLabels[status] || conditionLabels[status] || status.replaceAll("-", " ")); }
function itemOption(item) { return { value: item.id, label: `${item.productNumber} · ${item.name} · available ${item.availableQuantity} ${item.unit}` }; }
function movementRows(data, filter = null) {
  return data.stockMovements.filter((movement) => !filter || filter(movement)).map((movement) => {
    const item = getInventoryItem(data, movement.itemId);
    const tender = movement.tenderId ? getTender(data, movement.tenderId) : null;
    const purchase = movement.purchaseId ? data.purchases.find((entry) => entry.id === movement.purchaseId) : null;
    const invoiceId = movement.purchaseInvoiceId || purchase?.purchaseInvoiceId || "";
    const productNumber = item?.productNumber || movement.productNumber || "—";
    return { ...movement, productNumber, item, tender, searchText: `${movement.relatedDocument} ${productNumber} ${item?.name} ${movement.reason} ${tender?.tenderNumber} ${movement.movementType}`,
      linkedDocuments: [movement.relatedDocument, tender?.tenderNumber, movement.purchaseOrderId, invoiceId, movement.deliveryOrderId, movement.returnId, movement.auditId].filter(Boolean).join(" · ") };
  });
}

function showProductForm({ item, user, toast, context }) {
  showFormDialog({
    title: item ? `Edit ${item.productNumber}` : "Add inventory product",
    description: "Product identity and low-stock threshold only. Stock quantities change through traceable movements.",
    fields: [
      { name: "name", label: "Product name", required: true, value: item?.name || "" },
      { name: "modelSpec", label: "Model / specification", required: true, value: item?.modelSpec || "" },
      { name: "category", label: "Category", required: true, value: item?.category || "Electronics" },
      { name: "unit", label: "Unit", required: true, value: item?.unit || "unit" },
      { name: "minimumStock", label: "Low-stock alert level", type: "number", min: "0", step: "1", value: item?.minimumStock ?? 0 }
    ],
    submitLabel: item ? "Save product" : "Add product",
    onSubmit(values) {
      const result = item ? updateInventoryItem(item.id, values, user.id) : createInventoryItem(values, user.id);
      return showResult(result, { toast, context, success: item ? "Product details saved." : "Inventory product added." });
    }
  });
}

function showPurchaseReceiptForm({ data, user, toast, context }) {
  const eligible = data.purchases.filter((purchase) => purchase.status === "handed-over" && !purchase.inventoryReceiptMovementId);
  if (!eligible.length) { toast("No handed-over purchases are waiting for inventory receipt."); return; }
  showFormDialog({
    title: "Receive purchased components",
    description: "Only purchases already handed over to the warehouse can be received. This creates stock and links the purchase request, tender, order, supplier, and invoice.",
    fields: [
      { name: "purchaseId", label: "Purchase handover", type: "select", required: true, value: eligible[0].id, options: eligible.map((purchase) => {
        const request = getPurchaseRequest(data, purchase.purchaseRequestId), component = getComponent(data, purchase.componentId), tender = getTender(data, purchase.tenderId);
        return { value: purchase.id, label: `${request?.requestNumber || "Request"} · ${component?.name || "Component"} · ${tender?.tenderNumber || "Tender"} · qty ${purchase.quantity}` };
      }) },
      { name: "movementDate", label: "Warehouse receipt date", type: "date", required: true, value: today() },
      { name: "defectiveQuantity", label: "Defective units in this delivery", type: "number", min: "0", step: "1", required: true, value: 0 },
      { name: "minimumStock", label: "Low-stock alert level for new product", type: "number", min: "0", step: "1", value: 0 },
      { name: "category", label: "Category for new product record", value: "Electronics" },
      { name: "reason", label: "Receiving notes", type: "textarea", value: "" }
    ],
    submitLabel: "Receive into stock",
    onSubmit(values) {
      const purchase = data.purchases.find((entry) => entry.id === values.purchaseId);
      return confirmFormMutation(`Receive ${purchase?.quantity || "these"} purchased components into warehouse stock?`, () => receivePurchasedComponents(values.purchaseId, values, user.id), { context, toast, success: "Purchase received into inventory. Quantities and linked references were updated." });
    }
  });
}

function showFactoryReceiptForm({ data, user, toast, context }) {
  if (!data.inventoryItems.length) { toast("Add or receive an inventory product first."); return; }
  showFormDialog({
    title: "Record factory replacement",
    description: "Use this for replacement goods received from a factory. Defective units are recorded separately and stay unavailable.",
    fields: [
      { name: "itemId", label: "Product", type: "select", required: true, value: data.inventoryItems[0].id, options: data.inventoryItems.map(itemOption) },
      { name: "quantity", label: "Quantity received", type: "number", min: "1", step: "1", required: true, value: 1 },
      { name: "condition", label: "Received condition", type: "select", required: true, value: "good", options: [{ value: "good", label: "Usable" }, { value: "defective", label: "Defective / quarantine" }] },
      { name: "supplierId", label: "Factory / supplier", type: "select", value: data.suppliers[0]?.id || "", options: data.suppliers.map((entry) => ({ value: entry.id, label: entry.name })) },
      { name: "relatedDocument", label: "Factory replacement reference", required: true, value: "", placeholder: "Example: DEMO-FACTORY-REC-001" },
      { name: "movementDate", label: "Receipt date", type: "date", required: true, value: today() },
      { name: "reason", label: "Reason / condition notes", type: "textarea", required: true, value: "" }
    ],
    submitLabel: "Record factory receipt",
    onSubmit(values) {
      const item = getInventoryItem(data, values.itemId);
      return confirmFormMutation(`Add ${values.quantity} ${item?.unit || "unit"}(s) from the factory to recorded stock as ${values.condition}?`, () => recordFactoryStockIn(values.itemId, values, user.id), { context, toast, success: "Factory replacement receipt recorded." });
    }
  });
}

function showReturnForm({ data, user, toast, context }) {
  const deliveries = data.deliveryOrders.filter((delivery) => (user.roleId !== "representative" || delivery.representativeId === user.id) && data.inventoryItems.some((item) => item.id === delivery.itemId) && getDeliveredQuantity(delivery) > data.inventoryReturns.filter((entry) => entry.deliveryOrderId === delivery.id).reduce((total, entry) => total + Number(entry.quantity), 0));
  if (!deliveries.length) { toast("No delivered demo quantities are available to create a return against."); return; }
  const operationKey = createId("return-attempt");
  showFormDialog({
    title: "Log organization return",
    description: "A logged return is not added to usable stock. The warehouse receives it into quarantine and must inspect its condition.",
    fields: [
      { name: "deliveryOrderId", label: "Original delivery order", type: "select", required: true, value: deliveries[0].id, options: deliveries.map((delivery) => ({ value: delivery.id, label: `${delivery.deliveryNumber} · ${getInventoryItem(data, delivery.itemId)?.name} · delivered ${getDeliveredQuantity(delivery)}` })) },
      { name: "quantity", label: "Quantity returned", type: "number", min: "1", step: "1", required: true, value: 1 },
      { name: "reportedDate", label: "Return reported date", type: "date", required: true, value: today() },
      { name: "reason", label: "Return reason / support concern", type: "textarea", required: true, value: "" }
    ],
    submitLabel: "Log return for follow-up",
    onSubmit(values) {
      const result = createCustomerReturn({ ...values, operationKey }, user.id);
      return showResult(result, { toast, context, success: "Return logged. Manager support follow-up is flagged; usable stock is unchanged." });
    }
  });
}

function showInspectionForm({ record, user, toast, context }) {
  showFormDialog({
    title: `Inspect ${record.returnNumber}`,
    description: `${record.quantity} returned unit(s) are in quarantine. Usable units become available; defective units go to the damaged register.`,
    fields: [
      { name: "defectiveQuantity", label: `Defective units (0 to ${record.quantity})`, type: "number", min: "0", step: "1", required: true, value: 0 },
      { name: "inspectionDate", label: "Inspection date", type: "date", required: true, value: today() },
      { name: "notes", label: "Inspection notes", type: "textarea", required: true, value: "" }
    ],
    submitLabel: "Save inspection",
    onSubmit(values) {
      const defective = Number(values.defectiveQuantity);
      if (!Number.isInteger(defective) || defective < 0 || defective > record.quantity) { toast(`Enter a whole number from 0 to ${record.quantity}.`); return false; }
      return confirmFormMutation(`Release ${record.quantity - defective} unit(s) to available stock and mark ${defective} as defective?`, () => inspectCustomerReturn(record.id, values, user.id), { context, toast, success: "Inspection saved and stock updated." });
    }
  });
}

function showFollowUpForm({ record, user, toast, context }) {
  showFormDialog({
    title: `Support follow-up · ${record.returnNumber}`,
    description: "Track manager follow-up with the public-sector organization; this note does not change stock.",
    fields: [
      { name: "required", label: "Manager follow-up required", type: "select", required: true, value: String(record.supportFollowUpRequired), options: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }] },
      { name: "status", label: "Follow-up status", type: "select", required: true, value: record.supportFollowUpStatus, options: [{ value: "manager-follow-up-required", label: "Needs manager follow-up" }, { value: "contacted-organization", label: "Organization contacted" }, { value: "resolved", label: "Resolved" }, { value: "not-required", label: "Not required" }] },
      { name: "notes", label: "Support notes", type: "textarea", value: record.supportNotes || "" }
    ],
    submitLabel: "Save follow-up",
    onSubmit(values) {
      const result = updateReturnFollowUp(record.id, { ...values, required: values.required === "true" }, user.id);
      return showResult(result, { toast, context, success: "Return follow-up updated." });
    }
  });
}

function showFactoryReturnForm({ damaged, item, data, user, toast, context }) {
  const remaining = Number(damaged.quantity) - Number(damaged.returnedQuantity || 0);
  if (remaining <= 0) { toast("There is no damaged quantity left to return."); return; }
  showFormDialog({
    title: `Return damaged goods · ${damaged.damageNumber}`,
    description: "Confirm a defective-goods return to the linked factory. This decreases both physical stock and damaged quantity.",
    fields: [
      { name: "quantity", label: `Quantity to return (up to ${remaining})`, type: "number", min: "1", max: String(remaining), step: "1", required: true, value: remaining },
      { name: "supplierId", label: "Factory / supplier", type: "select", required: true, value: damaged.supplierId || data.suppliers[0]?.id || "", options: data.suppliers.map((entry) => ({ value: entry.id, label: entry.name })) },
      { name: "relatedDocument", label: "Factory return reference", required: true, value: "", placeholder: "Example: DEMO-FACTORY-RTN-001" },
      { name: "movementDate", label: "Return date", type: "date", required: true, value: today() },
      { name: "reason", label: "Return notes", type: "textarea", required: true, value: damaged.conditionNotes || "Defective goods returned to factory." }
    ],
    submitLabel: "Record factory return",
    onSubmit(values) {
      if (!Number.isInteger(Number(values.quantity)) || Number(values.quantity) > remaining) { toast(`Enter a whole number from 1 to ${remaining}.`); return false; }
      return confirmFormMutation(`Return ${values.quantity} defective ${item?.unit || "unit"}(s) of ${item?.name || "this product"} to the factory?`, () => returnDamagedToFactory(damaged.id, values, user.id), { context, toast, success: "Defective stock returned to the factory and movement recorded." });
    }
  });
}

function showAuditForm({ data, user, toast, context }) {
  if (!data.inventoryItems.length) { toast("Create or receive an inventory product before auditing stock."); return; }
  const employees = demoAccounts.map((account) => ({ value: account.id, label: account.fullName }));
  showFormDialog({
    title: "Record stock count",
    description: "This saves the recorded quantity, actual count, and difference. It never changes stock by itself.",
    fields: [
      { name: "itemId", label: "Product", type: "select", required: true, value: data.inventoryItems[0].id, options: data.inventoryItems.map((item) => ({ value: item.id, label: `${item.productNumber} · ${item.name} · recorded ${item.currentQuantity}` })) },
      { name: "actualQuantity", label: "Actual counted quantity", type: "number", min: "0", step: "1", required: true, value: "" },
      { name: "auditDate", label: "Audit date", type: "date", required: true, value: today() },
      { name: "responsibleUserId", label: "Responsible employee", type: "select", required: true, value: user.id, options: employees },
      { name: "notes", label: "Audit notes", type: "textarea", value: "" }
    ],
    submitLabel: "Save count for review",
    onSubmit(values) {
      if (!Number.isInteger(Number(values.actualQuantity)) || Number(values.actualQuantity) < 0) { toast("Use a whole number zero or above."); return false; }
      const result = recordStockAudit(values, user.id);
      return showResult(result, { toast, context, success: result.ok && result.value.difference === 0 ? "Audit matches recorded stock." : "Audit saved. Use the traceable adjustment action after review if needed." });
    }
  });
}

function showAuditAdjustmentForm({ audit, item, user, toast, context }) {
  showFormDialog({
    title: `Apply audit adjustment · ${audit.auditNumber}`,
    description: `Recorded ${audit.recordedQuantity}; counted ${audit.actualQuantity}. Stock changes only after this confirmed adjustment is saved.`,
    fields: [
      { name: "adjustmentDate", label: "Adjustment date", type: "date", required: true, value: today() },
      { name: "reason", label: "Adjustment reason", type: "textarea", required: true, value: audit.notes || "Verified physical count difference." }
    ],
    submitLabel: `Adjust to ${audit.actualQuantity}`,
    onSubmit(values) {
      return confirmFormMutation(`Adjust ${item?.name || audit.productNumber} from ${audit.recordedQuantity} to ${audit.actualQuantity}? A stock movement will record the difference.`, () => applyStockAuditAdjustment(audit.id, values, user.id), { context, toast, success: "Audit adjustment applied as a traceable stock movement." });
    }
  });
}

// Representatives see movements they recorded and movements of deliveries assigned to them.
function canSeeMovement(data, user, movement) {
  if (user.roleId !== "representative" || movement.actorId === user.id) return true;
  return data.deliveryOrders.some((delivery) => delivery.id === movement.deliveryOrderId && delivery.representativeId === user.id);
}

function itemDetailsLink(item, navigate) {
  return actionGroup([{ label: "Details", onClick: () => navigate("inventory-item-details", { id: item.id }) }]);
}

function renderDashboard(container, context) {
  const { data, navigate } = context;
  const manager = context.user.roleId === "manager";
  const totalUnits = data.inventoryItems.reduce((sum, item) => sum + Number(item.currentQuantity), 0);
  const availableUnits = data.inventoryItems.reduce((sum, item) => sum + Number(item.availableQuantity), 0);
  const cards = [["Product records", data.inventoryItems.length], ["Units on hand", totalUnits], ["Available units", availableUnits], ["Low stock alerts", data.inventoryItems.filter((item) => item.stockStatus === "low-stock" || item.stockStatus === "out-of-stock").length], ["Awaiting inspection", data.inventoryReturns.filter((item) => item.status === "pending-inspection").length], ["Damaged units", data.inventoryItems.reduce((sum, item) => sum + Number(item.damagedQuantity), 0)]];
  addPageHeader(container, "Inventory dashboard", "Warehouse balances and activity connected to purchases, tenders, and returns.", [makeButton("Stock overview", () => navigate("stock-overview"), "button button-primary"), ...(manager ? [makeButton("Receive purchase", () => navigate("stock-in"))] : [])]);
  const grid = createElement("section", "workflow-card-grid inventory-card-grid");
  for (const [label, value] of cards) { const card = createElement("article", `workflow-stat-card${label.includes("alert") || label.includes("Damaged") ? " inventory-alert-card" : ""}`); card.append(createElement("span", "", label), createElement("strong", "", numberText(value)), createElement("p", "", "Fictional demo inventory")); grid.append(card); }
  container.append(grid);
  const alertRows = data.inventoryItems.filter((item) => item.stockStatus !== "in-stock").map((item) => ({ ...item, searchText: `${item.productNumber} ${item.name} ${item.modelSpec}` }));
  const panel = makePanel("Stock alerts", "Low stock is based on the manager-set minimum; out-of-stock means no units are available after reservations, quarantine, and damage.");
  renderDataTable({ container: panel, rows: alertRows, columns: [
    { key: "productNumber", label: "Product", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.productNumber), createElement("small", "", row.name)); return cell; } },
    { key: "currentQuantity", label: "On hand", sortValue: (row) => row.currentQuantity }, { key: "availableQuantity", label: "Available", sortValue: (row) => row.availableQuantity },
    { key: "minimumStock", label: "Alert level", sortValue: (row) => row.minimumStock }, { key: "stockStatus", label: "Status", render: (row) => badge(row.stockStatus) },
    { key: "actions", label: "", sortable: false, render: (row) => itemDetailsLink(row, navigate) }
  ], pageSize: 5, searchPlaceholder: "Search stock alerts", emptyTitle: "No stock alerts", emptyText: "All demo products are above their low-stock thresholds." });
  container.append(panel);
}

function inventoryRows(data) {
  return data.inventoryItems.map((item) => ({ ...item, searchText: `${item.productNumber} ${item.name} ${item.modelSpec} ${item.category} ${(item.tenderIds || []).join(" ")}` }));
}

function itemColumns({ data, navigate, manager, editable = false, user, toast, context }) {
  return [
    { key: "productNumber", label: "Product ID", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.productNumber), createElement("small", "", row.name)); return cell; } },
    { key: "modelSpec", label: "Model / specification" }, { key: "category", label: "Category" }, { key: "unit", label: "Unit" },
    { key: "currentQuantity", label: "On hand", sortValue: (row) => row.currentQuantity, render: (row) => numberText(row.currentQuantity) },
    { key: "availableQuantity", label: "Available", sortValue: (row) => row.availableQuantity, render: (row) => numberText(row.availableQuantity) },
    { key: "reservedQuantity", label: "Reserved", sortValue: (row) => row.reservedQuantity, render: (row) => numberText(row.reservedQuantity) },
    { key: "condition", label: "Condition", render: (row) => badge(row.condition) },
    { key: "stockStatus", label: "Stock status", render: (row) => badge(row.stockStatus) },
    { key: "tenders", label: "Tender reference", render: (row) => (row.tenderIds || []).map((id) => getTender(data, id)?.tenderNumber || id).join(", ") || "—" },
    { key: "purchases", label: "Purchase reference", render: (row) => data.purchases.filter((purchase) => getComponentIds(row).includes(purchase.componentId) && purchase.inventoryReceiptMovementId).map((purchase) => data.purchaseInvoices.find((entry) => entry.id === purchase.purchaseInvoiceId)?.invoiceNumber).join(", ") || "—" },
    { key: "actions", label: "Actions", sortable: false, render: (row) => {
      const buttons = [{ label: "Details", onClick: () => navigate("inventory-item-details", { id: row.id }) }];
      if (manager && editable) buttons.push({ label: "Edit", onClick: () => showProductForm({ item: row, user, toast, context }) });
      return actionGroup(buttons);
    } }
  ];
}

function renderProducts(container, context) {
  const { data, user, navigate } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, "Products / components", "Product records may reference tender components. Stock quantities are changed only by recorded movements.", manager ? [makeButton("Add product", () => showProductForm({ user, toast: context.toast, context }), "button button-primary")] : []);
  const panel = makePanel("Product register", "Available units exclude reserved, quarantined, and damaged quantities.");
  renderDataTable({ container: panel, rows: inventoryRows(data), columns: [
    ...itemColumns({ data, navigate, manager, editable: true, user, toast: context.toast, context })
  ], pageSize: 8, searchPlaceholder: "Search product ID, name, model, or category", initialSort: "productNumber", filters: [
    { label: "Filter stock status", options: ["in-stock", "low-stock", "out-of-stock"], labelFor: (value) => stockStatusLabels[value], match: (row, value) => row.stockStatus === value },
    { label: "Filter condition", options: ["good", "mixed", "inspection-pending", "defective"], labelFor: (value) => conditionLabels[value], match: (row, value) => row.condition === value }
  ], emptyTitle: "No products recorded", emptyText: "Add a product or receive a purchased component into inventory." });
  container.append(panel);
}

function renderStockOverview(container, context) {
  const { data, navigate } = context;
  addPageHeader(container, "Stock overview", "Live quantities from recorded warehouse movements. This is a read-only view for non-manager roles.");
  const panel = makePanel("Current stock", "On hand includes quarantine and defective products. Available stock excludes them and any reserved units.");
  renderDataTable({ container: panel, rows: inventoryRows(data), columns: [
    { key: "productNumber", label: "Product ID", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.productNumber), createElement("small", "", row.name)); return cell; } },
    { key: "category", label: "Category" }, { key: "currentQuantity", label: "On hand", sortValue: (row) => row.currentQuantity, render: (row) => `${numberText(row.currentQuantity)} ${row.unit}` },
    { key: "availableQuantity", label: "Available", sortValue: (row) => row.availableQuantity, render: (row) => `${numberText(row.availableQuantity)} ${row.unit}` },
    { key: "quarantinedQuantity", label: "Quarantined", sortValue: (row) => row.quarantinedQuantity }, { key: "damagedQuantity", label: "Damaged", sortValue: (row) => row.damagedQuantity },
    { key: "minimumStock", label: "Minimum", sortValue: (row) => row.minimumStock }, { key: "stockStatus", label: "Status", render: (row) => badge(row.stockStatus) },
    { key: "actions", label: "", sortable: false, render: (row) => itemDetailsLink(row, navigate) }
  ], pageSize: 10, searchPlaceholder: "Search stock ID, product, model, or tender", initialSort: "productNumber", filters: [
    { label: "Filter stock status", options: ["in-stock", "low-stock", "out-of-stock"], labelFor: (value) => stockStatusLabels[value], match: (row, value) => row.stockStatus === value },
    { label: "Filter condition", options: ["good", "mixed", "inspection-pending", "defective"], labelFor: (value) => conditionLabels[value], match: (row, value) => row.condition === value }
  ] });
  container.append(panel);
}

function movementTableColumns(data, navigate) {
  return [
    { key: "movementDate", label: "Date", sortValue: (row) => row.movementDate, render: (row) => dateLabel(row.movementDate) },
    { key: "productNumber", label: "Product", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.productNumber), createElement("small", "", row.item?.name || "Product record")); return cell; } },
    { key: "direction", label: "Direction", render: (row) => badge(row.direction, row.direction === "in" ? "Stock In" : row.direction === "out" ? "Stock Out" : "Inspection") },
    { key: "movementType", label: "Movement type", render: (row) => movementLabels[row.movementType] || row.movementType },
    { key: "quantity", label: "Quantity", sortValue: (row) => row.quantity, render: (row) => `${numberText(row.quantity)} ${row.item?.unit || "unit"}` },
    { key: "relatedDocument", label: "Related document", render: (row) => row.relatedDocument || "—" },
    { key: "tender", label: "Tender", render: (row) => row.tender?.tenderNumber || "—" },
    { key: "reason", label: "Reason" },
    { key: "actorId", label: "Responsible user", render: (row) => demoAccounts.find((account) => account.id === row.actorId)?.fullName || row.actorId || "—" },
    { key: "actions", label: "Item", sortable: false, render: (row) => row.item ? itemDetailsLink(row.item, navigate) : "—" }
  ];
}

function renderStockIn(container, context) {
  const { data, user, navigate } = context;
  const manager = user.roleId === "manager";
  const actions = manager ? [makeButton("Receive purchase handover", () => showPurchaseReceiptForm({ data, user, toast: context.toast, context }), "button button-primary"), makeButton("Factory replacement", () => showFactoryReceiptForm({ data, user, toast: context.toast, context }))] : [];
  addPageHeader(container, "Stock In", "Purchase receipts (including units found defective) and factory replacements. Organization returns first enter quarantine through Returns Management.", actions);
  const panel = makePanel("Inbound movement register", "A purchase invoice receipt is linked to its purchase request, purchase order, supplier, tender, and invoice.");
  const rows = movementRows(data, (movement) => movement.direction === "in");
  renderDataTable({ container: panel, rows, columns: movementTableColumns(data, navigate), pageSize: 8, searchPlaceholder: "Search product, invoice, tender, or document", initialSort: "movementDate", initialDirection: -1, filters: [
    { label: "Filter inbound type", options: ["opening-balance", "purchase-receipt", "factory-defective", "factory-replacement", "customer-return", "audit-adjustment-in"], labelFor: (value) => movementLabels[value], match: (row, value) => row.movementType === value }
  ], emptyTitle: "No inbound movements", emptyText: manager ? "Receive a handed-over purchase or record a factory replacement." : "Inbound stock movements will appear here." });
  container.append(panel);
}

function renderStockOut(container, context) {
  const { data, user, navigate } = context;
  const canDeliver = ["manager", "representative"].includes(user.roleId);
  const actions = canDeliver ? [makeButton("Delivery orders", () => navigate("delivery-orders"), "button button-primary")] : [];
  if (user.roleId === "manager") actions.push(makeButton("Damaged products", () => navigate("damaged-products")));
  addPageHeader(container, "Stock Out", "Goods delivered through a representative and defective goods returned to factories.", actions);
  const panel = makePanel("Outbound movement register", "A delivery appears here only after the recipient confirms receipt.");
  const rows = movementRows(data, (movement) => movement.direction === "out" && canSeeMovement(data, user, movement));
  renderDataTable({ container: panel, rows, columns: movementTableColumns(data, navigate), pageSize: 8, searchPlaceholder: "Search product, delivery order, or tender", initialSort: "movementDate", initialDirection: -1, filters: [
    { label: "Filter outbound type", options: ["customer-delivery", "factory-return", "audit-adjustment-out"], labelFor: (value) => movementLabels[value], match: (row, value) => row.movementType === value }
  ], emptyTitle: "No outbound movements", emptyText: "Confirmed deliveries and factory returns will appear here." });
  container.append(panel);
}

function renderMovements(container, context) {
  const { data, navigate, user } = context;
  addPageHeader(container, "Stock movements", "Traceable history of quantity changes and inspection transfers.");
  const panel = makePanel("Movement history", "Audit adjustments show their audit reference. Customer returns remain quarantined until inspection.");
  const rows = movementRows(data, (movement) => canSeeMovement(data, user, movement));
  renderDataTable({ container: panel, rows, columns: movementTableColumns(data, navigate), pageSize: 10, searchPlaceholder: "Search product, user, document, or linked ID", initialSort: "movementDate", initialDirection: -1, filters: [
    { label: "Filter direction", options: ["in", "out", "transfer"], labelFor: (value) => value === "in" ? "Stock In" : value === "out" ? "Stock Out" : "Inspection / transfer", match: (row, value) => row.direction === value },
    { label: "Filter movement type", options: Object.keys(movementLabels), labelFor: (value) => movementLabels[value], match: (row, value) => row.movementType === value }
  ], emptyTitle: "No stock movements", emptyText: "Movement records will appear when stock is received, delivered, returned, or audited." });
  container.append(panel);
}

function renderReturns(container, context) {
  const { data, user, navigate } = context;
  const manager = user.roleId === "manager";
  const rows = data.inventoryReturns.filter((record) => manager || data.deliveryOrders.find((delivery) => delivery.id === record.deliveryOrderId)?.representativeId === user.id).map((record) => {
    const item = getInventoryItem(data, record.itemId);
    const delivery = data.deliveryOrders.find((entry) => entry.id === record.deliveryOrderId);
    const tender = getTender(data, record.tenderId);
    return { ...record, item, delivery, tender, searchText: `${record.returnNumber} ${item?.productNumber} ${item?.name} ${delivery?.deliveryNumber} ${tender?.tenderNumber} ${record.reason} ${record.supportFollowUpStatus}` };
  });
  addPageHeader(container, "Returns management", manager ? "Receive returned goods into quarantine, inspect condition, and track organization support follow-up." : "Log returned goods from your deliveries. The warehouse must inspect them before they can become available stock.", [makeButton("Log organization return", () => showReturnForm({ data, user, toast: context.toast, context }), "button button-primary")]);
  const panel = makePanel("Return register", "Usable goods are released only after inspection. Defective goods move to a separate damaged-products record.");
  const columns = [
    { key: "returnNumber", label: "Return", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.returnNumber), createElement("small", "", row.delivery?.deliveryNumber || "—")); return cell; } },
    { key: "item", label: "Product", render: (row) => row.item ? `${row.item.productNumber} · ${row.item.name}` : "—" },
    { key: "quantity", label: "Quantity", sortValue: (row) => row.quantity, render: (row) => `${numberText(row.quantity)} ${row.item?.unit || "unit"}` },
    { key: "reportedDate", label: "Reported", sortValue: (row) => row.reportedDate, render: (row) => dateLabel(row.reportedDate) },
    { key: "status", label: "Return status", render: (row) => badge(row.status, returnStatusLabels[row.status] || row.status) },
    { key: "supportFollowUpStatus", label: "Support follow-up", render: (row) => badge(row.supportFollowUpStatus, row.supportFollowUpStatus.replaceAll("-", " ")) },
    { key: "reason", label: "Reason" },
    { key: "actions", label: "Actions", sortable: false, render: (row) => {
      const buttons = [];
      if (manager && row.status === "awaiting-receipt") buttons.push({ label: "Receive to quarantine", onClick: () => showConfirmDialog(`Receive ${row.quantity} returned unit(s) for ${row.returnNumber} into quarantine? They will not be available for delivery.`, () => showResult(receiveCustomerReturn(row.id, { movementDate: today(), reason: "Returned goods received into inspection quarantine." }, user.id), { toast: context.toast, context, success: "Return received into quarantine; available quantity is unchanged." }), "Confirm returned goods receipt") });
      if (manager && row.status === "pending-inspection") buttons.push({ label: "Inspect", onClick: () => showInspectionForm({ record: row, user, toast: context.toast, context }) });
      if (manager) buttons.push({ label: "Follow-up", onClick: () => showFollowUpForm({ record: row, user, toast: context.toast, context }) });
      buttons.push({ label: "Product", onClick: () => navigate("inventory-item-details", { id: row.itemId }) });
      return actionGroup(buttons);
    } }
  ];
  renderDataTable({ container: panel, rows, columns, pageSize: 8, searchPlaceholder: "Search return, product, delivery, or tender", initialSort: "reportedDate", initialDirection: -1, filters: [
    { label: "Filter return status", options: Object.keys(returnStatusLabels), labelFor: (value) => returnStatusLabels[value], match: (row, value) => row.status === value },
    { label: "Filter follow-up", options: ["manager-follow-up-required", "contacted-organization", "resolved", "not-required"], labelFor: (value) => value.replaceAll("-", " "), match: (row, value) => row.supportFollowUpStatus === value }
  ], emptyTitle: "No returns recorded", emptyText: "Log a return against a completed delivery order." });
  container.append(panel);
}

function renderDamagedProducts(container, context) {
  const { data, user, navigate } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, "Damaged products", "Defective units remain separate from available stock until a confirmed factory return movement.");
  const rows = data.damagedProducts.map((record) => {
    const item = getInventoryItem(data, record.itemId);
    const supplier = data.suppliers.find((entry) => entry.id === record.supplierId);
    const returnRecord = data.inventoryReturns.find((entry) => entry.id === record.returnId);
    const remaining = Number(record.quantity) - Number(record.returnedQuantity || 0);
    return { ...record, item, supplier, returnRecord, remaining, searchText: `${record.damageNumber} ${item?.productNumber} ${item?.name} ${supplier?.name} ${record.conditionNotes} ${record.status}` };
  });
  const panel = makePanel("Damaged-products register", "The remaining damaged quantity is held out of available stock. Factory return records are kept in stock movement history.");
  renderDataTable({ container: panel, rows, columns: [
    { key: "damageNumber", label: "Damage record", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.damageNumber), createElement("small", "", row.item?.productNumber || "—")); return cell; } },
    { key: "item", label: "Product", render: (row) => row.item?.name || "—" }, { key: "quantity", label: "Identified", sortValue: (row) => row.quantity },
    { key: "remaining", label: "Still damaged", sortValue: (row) => row.remaining }, { key: "supplier", label: "Factory / supplier", render: (row) => row.supplier?.name || "—" },
    { key: "identifiedDate", label: "Identified", render: (row) => dateLabel(row.identifiedDate) }, { key: "conditionNotes", label: "Condition notes" },
    { key: "status", label: "Status", render: (row) => badge(row.status) },
    { key: "actions", label: "Actions", sortable: false, render: (row) => actionGroup([
      { label: "Product", onClick: () => navigate("inventory-item-details", { id: row.itemId }) },
      ...(manager && row.remaining > 0 ? [{ label: "Return to factory", onClick: () => showFactoryReturnForm({ damaged: row, item: row.item, data, user, toast: context.toast, context }) }] : [])
    ]) }
  ], pageSize: 8, searchPlaceholder: "Search damage record, product, supplier, or notes", filters: [
    { label: "Filter damage status", options: ["damaged-in-warehouse", "partially-returned-to-factory", "returned-to-factory"], labelFor: (value) => value.replaceAll("-", " "), match: (row, value) => row.status === value }
  ], emptyTitle: "No damaged products", emptyText: "Products marked defective during factory receipt or customer-return inspection appear here." });
  container.append(panel);
}

function renderStockAudit(container, context) {
  const { data, user } = context;
  const manager = user.roleId === "manager";
  addPageHeader(container, "Stock audit", "Record physical counts separately from stock. An adjustment is a second, confirmed, traceable action.", manager ? [makeButton("Record count", () => showAuditForm({ data, user, toast: context.toast, context }), "button button-primary")] : []);
  const rows = data.stockAudits.map((audit) => ({ ...audit, item: getInventoryItem(data, audit.itemId), searchText: `${audit.auditNumber} ${audit.productNumber} ${getInventoryItem(data, audit.itemId)?.name} ${audit.notes} ${audit.status}` }));
  const panel = makePanel("Audit register", "The recorded quantity is captured at count time. Applying an adjustment writes an audit-linked stock movement.");
  renderDataTable({ container: panel, rows, columns: [
    { key: "auditNumber", label: "Audit", render: (row) => { const cell = createElement("span"); cell.append(createElement("strong", "", row.auditNumber), createElement("small", "", row.productNumber)); return cell; } },
    { key: "item", label: "Product", render: (row) => row.item?.name || "—" }, { key: "recordedQuantity", label: "Recorded", sortValue: (row) => row.recordedQuantity },
    { key: "actualQuantity", label: "Counted", sortValue: (row) => row.actualQuantity }, { key: "difference", label: "Difference", sortValue: (row) => row.difference, render: (row) => row.difference > 0 ? `+${row.difference}` : numberText(row.difference) },
    { key: "auditDate", label: "Audit date", sortValue: (row) => row.auditDate, render: (row) => dateLabel(row.auditDate) },
    { key: "responsibleUserId", label: "Responsible", render: (row) => demoAccounts.find((account) => account.id === row.responsibleUserId)?.fullName || row.responsibleUserId },
    { key: "status", label: "Status", render: (row) => badge(row.status, row.status.replaceAll("-", " ")) },
    { key: "notes", label: "Notes" },
    { key: "actions", label: "Actions", sortable: false, render: (row) => manager && row.status === "pending-adjustment"
      ? actionGroup([{ label: "Review adjustment", onClick: () => showAuditAdjustmentForm({ audit: row, item: row.item, user, toast: context.toast, context }) }]) : "—" }
  ], pageSize: 8, searchPlaceholder: "Search audit, product, employee, or notes", filters: [
    { label: "Filter audit status", options: ["matched", "pending-adjustment", "adjusted", "outdated"], labelFor: (value) => value.replaceAll("-", " "), match: (row, value) => row.status === value }
  ], emptyTitle: "No audits recorded", emptyText: manager ? "Record a count to compare actual and recorded quantities." : "Stock audit records will appear here." });
  container.append(panel);
}

function renderItemDetails(container, context) {
  const { data, user, navigate, params } = context;
  const item = getInventoryItem(data, params.get("id"));
  if (!item) {
    addPageHeader(container, "Product details", "This inventory product could not be found.", [makeButton("Products / components", () => navigate("products-components"))]);
    return;
  }
  const component = item.componentId ? getComponent(data, item.componentId) : null;
  const manager = user.roleId === "manager";
  const actions = [makeButton("Products / components", () => navigate("products-components"))];
  if (manager) actions.push(makeButton("Edit product", () => showProductForm({ item, user, toast: context.toast, context }), "button button-primary"));
  addPageHeader(container, item.productNumber, `${item.category} · ${item.unit} · inventory item details`, actions);
  const banner = createElement("section", "detail-banner inventory-detail-banner");
  const copy = createElement("div");
  copy.append(createElement("div", "eyebrow", item.id), createElement("h1", "", item.name), createElement("p", "", item.modelSpec));
  const meta = createElement("div", "detail-meta");
  for (const [label, value] of [["Category", item.category], ["Unit", item.unit], ["Tender component", component ? `${getTender(data, component.tenderId)?.tenderNumber || "Tender"} · ${component.name}` : "General inventory item"], ["Condition", conditionLabels[item.condition] || item.condition]]) {
    const field = createElement("span"); field.append(createElement("strong", "", `${label}: `), document.createTextNode(value)); meta.append(field);
  }
  copy.append(meta);
  const status = createElement("div", "detail-actions"); status.append(badge(item.stockStatus)); banner.append(copy, status); container.append(banner);
  const stats = createElement("section", "detail-stats inventory-detail-stats");
  for (const [label, value] of [["On hand", item.currentQuantity], ["Available", item.availableQuantity], ["Reserved", item.reservedQuantity], ["Quarantined", item.quarantinedQuantity], ["Damaged", item.damagedQuantity], ["Low-stock alert", item.minimumStock]]) {
    const stat = createElement("div", "detail-stat"); stat.append(createElement("span", "", label), createElement("strong", "", `${numberText(value)} ${item.unit}`)); stats.append(stat);
  }
  container.append(stats);
  const relatedPanel = makePanel("Related records", "Tender component and procurement IDs stay connected to this warehouse product.");
  const purchaseRows = data.purchases.filter((purchase) => getComponentIds(item).includes(purchase.componentId) && (user.roleId !== "representative" || purchase.salesRepresentativeId === user.id)).map((purchase) => ({ ...purchase, tender: getTender(data, purchase.tenderId), request: getPurchaseRequest(data, purchase.purchaseRequestId), invoice: data.purchaseInvoices.find((entry) => entry.id === purchase.purchaseInvoiceId) }));
  renderDataTable({ container: relatedPanel, rows: purchaseRows, columns: [
    { key: "purchaseRequestId", label: "Purchase request", render: (row) => row.request?.requestNumber || row.purchaseRequestId },
    { key: "tender", label: "Tender", render: (row) => row.tender?.tenderNumber || "—" },
    { key: "purchaseOrderId", label: "Purchase order", render: (row) => data.purchaseOrders.find((entry) => entry.id === row.purchaseOrderId)?.purchaseOrderNumber || "—" },
    { key: "invoice", label: "Purchase invoice", render: (row) => row.invoice?.invoiceNumber || "—" },
    { key: "quantity", label: "Purchased", render: (row) => `${numberText(row.quantity)} ${item.unit}` },
    { key: "status", label: "Warehouse status", render: (row) => badge(row.warehouseHandoverStatus || row.status) }
  ], pageSize: 5, emptyTitle: "No linked purchases", emptyText: "Purchases for the related component will appear here." });
  container.append(relatedPanel);
  const movementPanel = makePanel("Movement history", "Every receipt, delivery, return, inspection, factory return, and audit adjustment for this item.");
  const rows = movementRows(data, (movement) => movement.itemId === item.id && canSeeMovement(data, user, movement));
  renderDataTable({ container: movementPanel, rows, columns: [
    { key: "movementDate", label: "Date", sortValue: (row) => row.movementDate, render: (row) => dateLabel(row.movementDate) },
    { key: "direction", label: "Direction", render: (row) => badge(row.direction, row.direction === "in" ? "Stock In" : row.direction === "out" ? "Stock Out" : "Inspection") },
    { key: "movementType", label: "Movement", render: (row) => movementLabels[row.movementType] || row.movementType },
    { key: "quantity", label: "Quantity", render: (row) => `${numberText(row.quantity)} ${item.unit}` },
    { key: "relatedDocument", label: "Document" }, { key: "reason", label: "Reason" }
  ], pageSize: 8, searchPlaceholder: "Search related document or reason", emptyTitle: "No movement history", emptyText: "This product has no warehouse activity yet." });
  container.append(movementPanel);
}

const inventoryPageIds = new Set(["inventory", "products-components", "stock-overview", "stock-in", "stock-out", "stock-movements", "returns-management", "damaged-products", "stock-audit", "inventory-item-details"]);

function renderInventoryPage(context) {
  const { container, pageId } = context;
  const data = getInventoryData();
  const pageContext = { ...context, data };
  container.replaceChildren();
  if (pageId === "inventory") renderDashboard(container, pageContext);
  else if (pageId === "products-components") renderProducts(container, pageContext);
  else if (pageId === "stock-overview") renderStockOverview(container, pageContext);
  else if (pageId === "stock-in") renderStockIn(container, pageContext);
  else if (pageId === "stock-out") renderStockOut(container, pageContext);
  else if (pageId === "stock-movements") renderMovements(container, pageContext);
  else if (pageId === "returns-management") renderReturns(container, pageContext);
  else if (pageId === "damaged-products") renderDamagedProducts(container, pageContext);
  else if (pageId === "stock-audit") renderStockAudit(container, pageContext);
  else if (pageId === "inventory-item-details") renderItemDetails(container, pageContext);
}

Object.assign(window.ERP, { inventoryPageIds, renderInventoryPage });
})();
