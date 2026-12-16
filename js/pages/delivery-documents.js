// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { documentTypeLabels } = window.ESTS;
const { getDelivery, getDeliverySummary, getDocument, getRepresentativeName } = window.ESTS;
const { createElement } = window.ESTS;
const { addPageHeader, dateLabel, makeButton } = window.ESTS;

// Printable internal templates. The browser's own print window can also save them as PDF.

// The return record comes from the Phase 4 returns list; the others are delivery documents.
function findRecord(data, delivery, type, returnId) {
  if (type !== "return") return getDocument(data, delivery.id, type);
  const record = data.inventoryReturns.find((entry) => entry.id === returnId && entry.deliveryOrderId === delivery.id);
  return record && { number: record.returnNumber, documentDate: record.reportedDate, returnedQuantity: record.quantity, notes: record.reason };
}

function documentRows(data, delivery, record, type) {
  const { item, tender, supplyOrder } = getDeliverySummary(data, delivery);
  const rows = [
    ["Delivery order", delivery.deliveryNumber], ["Organization", delivery.organization],
    ["Tender", tender?.tenderNumber], ["Supply order received", supplyOrder?.supplyOrderNumber],
    ["Product", `${item?.name} (${item?.modelSpec})`], ["Order quantity", `${delivery.quantity} ${item?.unit}`],
    ["Representative", getRepresentativeName(delivery.representativeId)], ["Expected delivery", dateLabel(delivery.expectedDate)]
  ];
  if (type === "confirmation") {
    rows.push(["Actual delivery", dateLabel(delivery.actualDate)], ["Accepted", record.acceptedQuantity], ["Returned at handover", record.returnedQuantity],
      ["Recipient", record.recipientName], ["Proof reference", record.proofReference]);
  }
  if (type === "return") rows.push(["Returned quantity", record.returnedQuantity]);
  rows.push([type === "return" ? "Return reason" : "Notes", record.notes || "—"]);
  return rows;
}

function renderDocumentPage(context) {
  const { container, data, user, params, navigate } = context;
  const delivery = getDelivery(data, params.get("id"));
  const type = params.get("type");
  const allowed = delivery && (user.roleId !== "representative" || delivery.representativeId === user.id);
  const record = allowed && findRecord(data, delivery, type, params.get("returnId"));
  if (!record) {
    addPageHeader(container, "Document", "This document does not exist or is not available to you.");
    return;
  }

  addPageHeader(container, documentTypeLabels[type], "Preview before printing.", [
    makeButton("Back to shipment", () => navigate("shipment-details", { id: delivery.id })),
    makeButton("Print", () => window.print(), "button button-primary")
  ]);

  const sheet = createElement("article", "print-sheet");
  const logo = createElement("img", "print-logo");
  logo.src = "assets/images/al-farouk-logo.jpg";
  logo.alt = "Electronics Supply and Tender System logo";
  sheet.append(logo, createElement("h2", "", documentTypeLabels[type]), createElement("p", "print-label", "Internal system template · not an official legal document · demo data"));
  sheet.append(createElement("p", "", `Document ${record.number} · ${dateLabel(record.documentDate)}`));

  const table = createElement("table", "print-table");
  const body = createElement("tbody");
  for (const [label, value] of documentRows(data, delivery, record, type)) {
    const row = createElement("tr");
    row.append(createElement("th", "", label), createElement("td", "", String(value ?? "—")));
    body.append(row);
  }
  table.append(body);
  sheet.append(table);

  const signatures = createElement("div", "print-signatures");
  for (const label of ["Prepared by", "Representative", "Recipient"]) signatures.append(createElement("span", "", label));
  sheet.append(signatures);
  container.append(sheet);
}

Object.assign(window.ESTS, { renderDocumentPage });
})();
