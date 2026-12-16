// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};

// Fictional electronics tenders, manufacturers, and purchase activity for interface testing.
const demoErpSeed = {
  tenders: [
    { id: "tender-demo-001", tenderNumber: "TDR-DEMO-001", name: "Network power equipment", organization: "Public Sector Company (demo)", description: "Sample request for network power and control equipment.", submissionDate: "2026-12-20", deadline: "2026-12-28", status: "pricing", executionStatus: "not-started", notes: "Demo record only.", attachmentNames: ["power-specification-demo.pdf"], createdAt: "2026-12-10T09:00:00.000Z" },
    { id: "tender-demo-002", tenderNumber: "TDR-DEMO-002", name: "Network switching equipment", organization: "Public Sector Company (demo)", description: "Sample managed switch requirement for demonstration.", submissionDate: "2026-12-10", deadline: "2026-12-12", status: "submitted", executionStatus: "not-started", notes: "Bid example is illustrative.", attachmentNames: [], createdAt: "2026-12-04T09:00:00.000Z" },
    { id: "tender-demo-003", tenderNumber: "TDR-DEMO-003", name: "Wireless access equipment", organization: "Public Sector Company (demo)", description: "Awarded sample tender with linked purchase activity.", submissionDate: "2026-12-02", deadline: "2026-12-04", status: "awarded", executionStatus: "pending", notes: "Sample workflow; not an actual award.", attachmentNames: [], createdAt: "2026-11-28T09:00:00.000Z" },
    { id: "tender-demo-004", tenderNumber: "TDR-DEMO-004", name: "Control and measurement devices", organization: "Public Sector Company (demo)", description: "New sample tender awaiting review.", submissionDate: "2027-01-08", deadline: "2027-01-14", status: "new", executionStatus: "not-started", notes: "Demo record only.", attachmentNames: [], createdAt: "2026-12-13T09:00:00.000Z" },
    { id: "tender-demo-005", tenderNumber: "TDR-DEMO-005", name: "Backup storage units", organization: "Public Sector Company (demo)", description: "Rejected sample used to show tender status history.", submissionDate: "2026-11-20", deadline: "2026-11-23", status: "rejected", executionStatus: "not-started", notes: "Fictional example.", attachmentNames: [], createdAt: "2026-11-12T09:00:00.000Z" }
  ],
  components: [
    { id: "component-demo-001-a", tenderId: "tender-demo-001", name: "DIN-rail power supply", modelSpec: "24V DC, 10A, industrial", requiredQuantity: 18, unit: "unit", estimatedUnitPrice: 2450, availability: "needs-pricing", notes: "Demo component." },
    { id: "component-demo-001-b", tenderId: "tender-demo-001", name: "Managed network switch", modelSpec: "24-port, gigabit, managed", requiredQuantity: 6, unit: "unit", estimatedUnitPrice: 12800, availability: "needs-pricing", notes: "Demo component." },
    { id: "component-demo-002-a", tenderId: "tender-demo-002", name: "Managed network switch", modelSpec: "48-port, gigabit, managed", requiredQuantity: 12, unit: "unit", estimatedUnitPrice: 19300, availability: "available", notes: "Demo component." },
    { id: "component-demo-003-a", tenderId: "tender-demo-003", name: "Wireless access point", modelSpec: "Wi-Fi 6, ceiling mount", requiredQuantity: 12, unit: "unit", estimatedUnitPrice: 9200, availability: "available", notes: "Demo component." },
    { id: "component-demo-003-b", tenderId: "tender-demo-003", name: "PoE injector", modelSpec: "802.3at, gigabit", requiredQuantity: 24, unit: "unit", estimatedUnitPrice: 3800, availability: "available", notes: "Demo component." },
    { id: "component-demo-004-a", tenderId: "tender-demo-004", name: "Digital multimeter", modelSpec: "True RMS, handheld", requiredQuantity: 10, unit: "unit", estimatedUnitPrice: 4200, availability: "unknown", notes: "Demo component." },
    { id: "component-demo-005-a", tenderId: "tender-demo-005", name: "Network attached storage", modelSpec: "4-bay, rack capable", requiredQuantity: 3, unit: "unit", estimatedUnitPrice: 28500, availability: "unknown", notes: "Demo component." }
  ],
  submittedBids: [
    { id: "submitted-bid-demo-001", bidNumber: "BID-DEMO-001", tenderId: "tender-demo-002", amount: 231600, submittedAt: "2026-12-10", notes: "Illustrative submitted bid.", status: "submitted" }
  ],
  suppliers: [
    { id: "supplier-demo-001", name: "Demo Manufacturer North", type: "manufacturer", notes: "Fictional manufacturer for demonstration." },
    { id: "supplier-demo-002", name: "Demo Electronics Supply", type: "manufacturer", notes: "Fictional manufacturer for demonstration." },
    { id: "supplier-demo-003", name: "Demo Components Works", type: "manufacturer", notes: "Fictional manufacturer for demonstration." }
  ],
  supplyOrders: [
    { id: "so-demo-001", supplyOrderNumber: "SO-DEMO-001", tenderId: "tender-demo-003", status: "pending", receivedDate: "2026-12-06", notes: "Fictional supply order for workflow preview." }
  ],
  purchaseRequests: [
    { id: "request-demo-001", requestNumber: "PR-DEMO-001", tenderId: "tender-demo-003", componentId: "component-demo-003-a", supplyOrderId: "so-demo-001", requestedQuantity: 12, assignedRepresentativeId: "demo-representative", status: "pricing", selectedManufacturerPriceId: "", purchaseId: "", purchaseInvoiceId: "", createdAt: "2026-12-06T10:00:00.000Z" },
    { id: "request-demo-002", requestNumber: "PR-DEMO-002", tenderId: "tender-demo-003", componentId: "component-demo-003-b", supplyOrderId: "so-demo-001", requestedQuantity: 24, assignedRepresentativeId: "demo-representative", status: "purchased", selectedManufacturerPriceId: "price-demo-003", purchaseId: "purchase-demo-001", purchaseInvoiceId: "invoice-demo-001", createdAt: "2026-12-06T10:30:00.000Z" }
  ],
  manufacturerPrices: [
    { id: "price-demo-001", priceNumber: "PRC-DEMO-001", purchaseRequestId: "request-demo-001", tenderId: "tender-demo-003", componentId: "component-demo-003-a", supplyOrderId: "so-demo-001", supplierId: "supplier-demo-001", salesRepresentativeId: "demo-representative", quantity: 12, unitPrice: 8800, totalPrice: 105600, priceDate: "2026-12-07", notes: "Sample manufacturer price; available.", status: "available", selectedByManagerId: "" },
    { id: "price-demo-002", priceNumber: "PRC-DEMO-002", purchaseRequestId: "request-demo-001", tenderId: "tender-demo-003", componentId: "component-demo-003-a", supplyOrderId: "so-demo-001", supplierId: "supplier-demo-002", salesRepresentativeId: "demo-representative", quantity: 12, unitPrice: 9250, totalPrice: 111000, priceDate: "2026-12-08", notes: "Sample manufacturer price; available.", status: "available", selectedByManagerId: "" },
    { id: "price-demo-003", priceNumber: "PRC-DEMO-003", purchaseRequestId: "request-demo-002", tenderId: "tender-demo-003", componentId: "component-demo-003-b", supplyOrderId: "so-demo-001", supplierId: "supplier-demo-003", salesRepresentativeId: "demo-representative", quantity: 24, unitPrice: 3650, totalPrice: 87600, priceDate: "2026-12-07", notes: "Sample price selected by General Manager.", status: "selected", selectedByManagerId: "demo-manager" }
  ],
  purchases: [
    { id: "purchase-demo-001", purchaseRequestId: "request-demo-002", purchaseInvoiceId: "invoice-demo-001", tenderId: "tender-demo-003", componentId: "component-demo-003-b", supplyOrderId: "so-demo-001", manufacturerPriceId: "price-demo-003", supplierId: "supplier-demo-003", salesRepresentativeId: "demo-representative", quantity: 24, unitPrice: 3650, totalPrice: 87600, status: "purchased", purchasedAt: "2026-12-09T11:00:00.000Z", warehouseHandoverStatus: "pending" }
  ],
  purchaseInvoices: [
    { id: "invoice-demo-001", invoiceNumber: "PINV-DEMO-001", purchaseId: "purchase-demo-001", purchaseRequestId: "request-demo-002", componentId: "component-demo-003-b", tenderId: "tender-demo-003", supplyOrderId: "so-demo-001", supplierId: "supplier-demo-003", salesRepresentativeId: "demo-representative", invoiceDate: "2026-12-09", amount: 87600, accountingStatus: "pending", notes: "Illustrative invoice only." }
  ],
  warehouseHandovers: [],
  inventoryItems: [
    { id: "inventory-demo-001", componentId: "component-demo-002-a", name: "Managed network switch", modelSpec: "48-port, gigabit, managed", category: "Networking", unit: "unit", unitPrice: 19300, currentQuantity: 20, availableQuantity: 20, reservedQuantity: 0, quarantinedQuantity: 0, damagedQuantity: 0, minimumStock: 5, condition: "good", tenderIds: ["tender-demo-002"], createdAt: "2026-12-01T09:00:00.000Z" },
    { id: "inventory-demo-002", componentId: "component-demo-003-a", name: "Wireless access point", modelSpec: "Wi-Fi 6, ceiling mount", category: "Networking", unit: "unit", unitPrice: 8800, currentQuantity: 8, availableQuantity: 8, reservedQuantity: 0, quarantinedQuantity: 0, damagedQuantity: 0, minimumStock: 4, condition: "good", tenderIds: ["tender-demo-003"], createdAt: "2026-12-02T09:00:00.000Z" },
    { id: "inventory-demo-003", componentId: "component-demo-001-a", name: "DIN-rail power supply", modelSpec: "24V DC, 10A, industrial", category: "Power equipment", unit: "unit", unitPrice: 2450, currentQuantity: 4, availableQuantity: 4, reservedQuantity: 0, quarantinedQuantity: 0, damagedQuantity: 0, minimumStock: 6, condition: "good", tenderIds: ["tender-demo-001"], createdAt: "2026-12-03T09:00:00.000Z" }
  ],
  stockMovements: [
    { id: "movement-demo-001", itemId: "inventory-demo-001", itemName: "Managed network switch", componentId: "component-demo-002-a", tenderId: "tender-demo-002", direction: "in", movementType: "opening-balance", quantity: 20, price: 19300, movementDate: "2026-12-01", reason: "Fictional opening quantity for demonstration.", relatedDocument: "OPEN-DEMO-001", actorId: "demo-manager" },
    { id: "movement-demo-002", itemId: "inventory-demo-002", itemName: "Wireless access point", componentId: "component-demo-003-a", tenderId: "tender-demo-003", direction: "in", movementType: "opening-balance", quantity: 8, price: 8800, movementDate: "2026-12-02", reason: "Fictional opening quantity for demonstration.", relatedDocument: "OPEN-DEMO-002", actorId: "demo-manager" },
    { id: "movement-demo-003", itemId: "inventory-demo-003", itemName: "DIN-rail power supply", componentId: "component-demo-001-a", tenderId: "tender-demo-001", direction: "in", movementType: "opening-balance", quantity: 4, price: 2450, movementDate: "2026-12-03", reason: "Fictional opening quantity for demonstration.", relatedDocument: "OPEN-DEMO-003", actorId: "demo-manager" }
  ],
  deliveryOrders: [],
  inventoryReturns: [],
  damagedProducts: [],
  factoryReturns: [],
  stockAudits: [],
  pscContacts: [
    { id: "psc-contact-demo-001", tenderId: "tender-demo-001", channel: "electronic", contactDate: "2026-12-10", notes: "Received tender invitation via email.", actorId: "demo-manager" }
  ],
  companySubmissions: [
    { id: "sub-demo-001", tenderId: "tender-demo-002", submittedDate: "2026-12-10", notes: "Submitted bid on behalf of the company.", actorId: "demo-manager" }
  ],
  powersOfAttorney: [
    { id: "poa-demo-001", date: "2026-01-01", status: "Granted", actorId: "demo-owner" }
  ],
  signedDocuments: [
    { id: "sig-demo-001", documentName: "Tender TDR-DEMO-002 Authorization", date: "2026-12-09", actorId: "demo-manager", roleId: "manager" }
  ],
  pscCollections: [],
  activityHistory: []
};

Object.assign(window.ESTS, { demoErpSeed });
})();
