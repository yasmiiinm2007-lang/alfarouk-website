// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};

// Lists the company may want to change later. They are proposed values, not confirmed rules.

const deliveryStatusLabels = {
  ready: "Ready", assigned: "Assigned", "in-transit": "In Transit", delayed: "Delayed", delivered: "Delivered",
  "partially-delivered": "Partially Delivered", returned: "Returned", cancelled: "Cancelled"
};

const penaltyStatusLabels = {
  "not-assessed": "Not assessed", "under-review": "Under review", imposed: "Imposed", waived: "Waived", none: "No penalty"
};

const shipmentStatusLabels = {
  preparing: "Preparing", shipped: "Shipped", arrived: "Arrived", received: "Received", cancelled: "Cancelled"
};

const documentTypeLabels = {
  permit: "Delivery Permit", "supply-order": "Supply Order", confirmation: "Delivery Confirmation", return: "Return Record"
};

// Sample records only. The first one matches the representative demo login.
const sampleRepresentatives = [
  { id: "demo-representative", name: "Sales Representative (sample)" },
  { id: "sample-representative-b", name: "Sample Representative B" }
];

Object.assign(window.ESTS, { deliveryStatusLabels, penaltyStatusLabels, shipmentStatusLabels, documentTypeLabels, sampleRepresentatives });
})();
