// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};

// Lists the company may want to change later. They are proposed values, not confirmed rules.

const deliveryStatusLabels = {
  ready: "Ready", assigned: "Assigned", "in-transit": "In Transit", delayed: "Delayed", delivered: "Delivered",
  "partially-delivered": "Partially Delivered", returned: "Returned", cancelled: "Cancelled"
};

const penaltyStatusLabels = {
  "not-assessed": "Not assessed", "under-review": "Under review", imposed: "Imposed", waived: "Waived", none: "No penalty"
};

const shipmentStatusLabels = {
  preparing: "Preparing", shipped: "Shipped", arrived: "Arrived", "received": "Received", cancelled: "Cancelled"
};

const customsStatusLabels = {
  "not-started": "Not started", "documents-pending": "Documents pending", "under-clearance": "Under clearance",
  cleared: "Cleared", "on-hold": "On hold"
};

const documentTypeLabels = {
  permit: "Delivery Permit", "supply-order": "Supply Order", confirmation: "Delivery Confirmation", return: "Return Record"
};

// Sample records only. The first one matches the representative demo login.
const sampleRepresentatives = [
  { id: "demo-representative", name: "Sales Representative (sample)" },
  { id: "sample-representative-b", name: "Sample Representative B" }
];

Object.assign(window.ERP, { deliveryStatusLabels, penaltyStatusLabels, shipmentStatusLabels, customsStatusLabels, documentTypeLabels, sampleRepresentatives });
})();
