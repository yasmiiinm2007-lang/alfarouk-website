// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};

// All values below are illustrative demo data, not company records.
const dashboards = {
  owner: {
    heading: "Company overview",
    subtitle: "A sample view of tenders, operations, and financial performance.",
    metrics: [
      { label: "Total tenders", value: "28", detail: "7 active · demo", icon: "▤" },
      { label: "Completed operations", value: "19", detail: "Sample period · demo", icon: "✓" },
      { label: "Revenue", value: "EGP 2.48M", detail: "Illustrative sample · demo", icon: "↓" },
      { label: "Net profit", value: "EGP 386.5K", detail: "Illustrative sample · demo", icon: "↗" },
      { label: "Returns", value: "12", detail: "Sample period · demo", icon: "↩" },
      { label: "Outstanding payments", value: "EGP 742K", detail: "Illustrative sample · demo", icon: "◷" }
    ],
    panelTitle: "Monthly financial overview",
    panelSubtitle: "Sample cash movement · July–December 2026",
    chart: [
      { month: "Jul", first: 320, second: 250 }, { month: "Aug", first: 410, second: 286 },
      { month: "Sep", first: 385, second: 310 }, { month: "Oct", first: 520, second: 360 },
      { month: "Nov", first: 470, second: 392 }, { month: "Dec", first: 610, second: 418 }
    ],
    chartLabels: ["Cash In (sample EGP thousands)", "Cash Out (sample EGP thousands)"],
    sideTitle: "Operational snapshot",
    activities: [
      { title: "Tender activity", detail: "28 sample tenders recorded in this illustration", time: "Demo" },
      { title: "Completed operations", detail: "19 sample operations marked complete", time: "Demo" },
      { title: "Returns follow-up", detail: "12 sample returns shown for overview", time: "Demo" }
    ]
  },
  manager: {
    heading: "Operations overview",
    subtitle: "Sample operational queues for tender, purchasing, stock, and delivery work.",
    metrics: [
      { label: "Active tenders", value: "7", detail: "Sample records · demo", icon: "▤" },
      { label: "Pending orders", value: "11", detail: "Sample records · demo", icon: "⇄" },
      { label: "Stock items", value: "284", detail: "Illustrative count · demo", icon: "▦" },
      { label: "Pending deliveries", value: "4", detail: "Sample schedule · demo", icon: "➤" },
      { label: "Shipments in progress", value: "6", detail: "Sample status · demo", icon: "↗" },
      { label: "Operational activities", value: "18", detail: "Sample period · demo", icon: "◴" }
    ],
    panelTitle: "Operational activities",
    panelSubtitle: "Illustrative workload by area · demo data",
    queues: [
      { label: "Tender review", value: 5, max: 8, color: "" }, { label: "Purchase follow-up", value: 4, max: 8, color: "is-teal" },
      { label: "Warehouse checks", value: 6, max: 8, color: "is-amber" }, { label: "Delivery planning", value: 3, max: 8, color: "" }
    ],
    sideTitle: "Recent operational activity",
    activities: [
      { title: "Tender review", detail: "Sample tender moved to review", time: "Demo" },
      { title: "Purchase follow-up", detail: "Sample request awaiting manufacturer pricing", time: "Demo" },
      { title: "Warehouse check", detail: "Sample receipt awaiting inspection", time: "Demo" },
      { title: "Delivery planning", detail: "Sample shipment being prepared", time: "Demo" }
    ]
  },
  representative: {
    heading: "My work overview",
    subtitle: "Sample assignments and delivery follow-up for a sales representative.",
    metrics: [
      { label: "Assigned orders", value: "6", detail: "Sample assignments · demo", icon: "▣" },
      { label: "Required components", value: "18", detail: "Illustrative count · demo", icon: "▦" },
      { label: "Pending purchases", value: "3", detail: "Sample requests · demo", icon: "⇄" },
      { label: "Upcoming deliveries", value: "2", detail: "Sample schedule · demo", icon: "➤" },
      { label: "Completed deliveries", value: "14", detail: "Sample period · demo", icon: "✓" },
      { label: "Returned products", value: "2", detail: "Sample follow-up · demo", icon: "↩" }
    ],
    panelTitle: "Work queue",
    panelSubtitle: "Illustrative assignments · demo data",
    queues: [
      { label: "Collect manufacturer pricing", value: 3, max: 6, color: "" }, { label: "Prepare components", value: 4, max: 6, color: "is-teal" },
      { label: "Confirm delivery", value: 2, max: 6, color: "is-amber" }, { label: "Follow up returns", value: 2, max: 6, color: "" }
    ],
    sideTitle: "Upcoming activity",
    activities: [
      { title: "Purchase request PR-DEMO-04", detail: "Collect pricing for required components", time: "Upcoming" },
      { title: "Delivery DEL-DEMO-12", detail: "Prepare sample delivery handover", time: "Upcoming" },
      { title: "Return RET-DEMO-02", detail: "Follow up on sample returned products", time: "Open" }
    ]
  },
  accountant: {
    heading: "Finance overview",
    subtitle: "Sample invoice and cash movement summary for the accounting workspace.",
    metrics: [
      { label: "Total invoices", value: "38", detail: "Sample records · demo", icon: "▧" },
      { label: "Cash In", value: "EGP 1.28M", detail: "Illustrative sample · demo", icon: "↓" },
      { label: "Cash Out", value: "EGP 914K", detail: "Illustrative sample · demo", icon: "↑" },
      { label: "Outstanding amounts", value: "EGP 566K", detail: "Illustrative sample · demo", icon: "◷" },
      { label: "Monthly expenses", value: "EGP 418K", detail: "Illustrative sample · demo", icon: "↗" },
      { label: "Invoice history", value: "38", detail: "Sample records · demo", icon: "◴" }
    ],
    panelTitle: "Monthly financial overview",
    panelSubtitle: "Sample Cash In and Cash Out · July–December 2026",
    chart: [
      { month: "Jul", first: 180, second: 150 }, { month: "Aug", first: 195, second: 164 },
      { month: "Sep", first: 210, second: 175 }, { month: "Oct", first: 220, second: 188 },
      { month: "Nov", first: 225, second: 201 }, { month: "Dec", first: 250, second: 218 }
    ],
    chartLabels: ["Cash In (sample EGP thousands)", "Cash Out (sample EGP thousands)"],
    sideTitle: "Invoice follow-up",
    activities: [
      { title: "Sales invoices", detail: "26 illustrative sample invoices", time: "Demo" },
      { title: "Purchase invoices", detail: "9 illustrative sample invoices", time: "Demo" },
      { title: "Return invoices", detail: "3 illustrative sample invoices", time: "Demo" }
    ]
  }
};

Object.assign(window.ESTS, { dashboards });
})();
