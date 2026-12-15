// Shared names live in window.ERP, so index.html works without a server.
(() => {
"use strict";
window.ERP = window.ERP || {};
const { dashboards } = window.ERP;
const { pageCatalog, canAccessPage, getRoleNavigation, roles } = window.ERP;
const { authenticate, endSession, getCurrentUser, getDemoAccountByRole } = window.ERP;
const { readStorage, writeStorage } = window.ERP;
const { renderDashboard, renderPlaceholder, renderRoleNavigation, setTheme, showToast } = window.ERP;
const { renderTenderPage, tenderPageIds } = window.ERP;
const { procurementPageIds, renderProcurementPage } = window.ERP;
const { inventoryPageIds, renderInventoryPage } = window.ERP;
const { deliveryPageIds, renderDeliveryPage } = window.ERP;
const { getDeliveryData, openStatuses, isOverdue } = window.ERP;
const { getAccountingData, outstanding } = window.ERP;
const { dateLabel, createElement } = window.ERP;
const { accountingPageIds, renderAccountingPage } = window.ERP;
const { financePageIds, renderFinancePage } = window.ERP;
const { renderReportPage, reportPageIds } = window.ERP;

const loginView = document.querySelector("#loginView");
const appShell = document.querySelector("#appShell");
const navigation = document.querySelector("#navigation");
const navSearch = document.querySelector("#navSearch");
const mainContent = document.querySelector("#mainContent");
let currentUser = null;

function initializeTheme() {
  const savedTheme = readStorage("theme", "light");
  setTheme(savedTheme === "dark" ? "dark" : "light");
  document.querySelector("#themeToggle").addEventListener("click", toggleTheme);
  document.querySelector("#loginThemeToggle").addEventListener("click", toggleTheme);
}

function toggleTheme() {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(nextTheme);
  writeStorage("theme", nextTheme);
}

function showLogin() {
  loginView.hidden = false;
  appShell.hidden = true;
  document.title = "Al-Farouk ERP | Sign in";
}

function showWorkspace() {
  loginView.hidden = true;
  appShell.hidden = false;
  updateProfile();
}

function updateProfile() {
  const role = roles[currentUser.roleId];
  document.querySelector("#profileName").textContent = currentUser.fullName;
  document.querySelector("#profileRole").textContent = role.label;
  document.querySelector("#profileAvatar").textContent = role.initials;
  document.querySelector("#profileMenuHeading").textContent = currentUser.fullName;
  document.querySelector("#profileMenuRole").textContent = role.label;
}

function showLoginError(message) {
  document.querySelector("#loginFeedback").textContent = message;
}

function clearLoginErrors() {
  document.querySelector("#usernameError").textContent = "";
  document.querySelector("#passwordError").textContent = "";
  document.querySelector("#loginFeedback").textContent = "";
}

function renderDemoAccounts() {
  const demoList = document.querySelector("#demoAccountList");
  demoList.replaceChildren();

  for (const [roleId, role] of Object.entries(roles)) {
    const account = getDemoAccountByRole(roleId);
    const button = document.createElement("button");
    button.className = "demo-account-button";
    button.type = "button";
    button.textContent = `Use ${role.label} demo`;
    button.addEventListener("click", () => {
      document.querySelector("#username").value = account.username;
      document.querySelector("#password").value = account.password;
      clearLoginErrors();
      document.querySelector("#password").focus();
    });
    demoList.append(button);
  }
}

function initializeLogin() {
  const password = document.querySelector("#password");
  const passwordToggle = document.querySelector("#passwordToggle");
  const loginForm = document.querySelector("#loginForm");

  passwordToggle.addEventListener("click", () => {
    const shouldShow = password.type === "password";
    password.type = shouldShow ? "text" : "password";
    passwordToggle.textContent = shouldShow ? "Hide" : "Show";
    passwordToggle.setAttribute("aria-label", shouldShow ? "Hide password" : "Show password");
    passwordToggle.setAttribute("aria-pressed", String(shouldShow));
  });

  document.querySelector("#recoveryButton").addEventListener("click", () => {
    showToast("Password recovery needs a connected backend. Contact your system administrator.");
  });

  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    clearLoginErrors();

    const usernameInput = document.querySelector("#username");
    const passwordInput = document.querySelector("#password");
    const username = usernameInput.value.trim();
    const passwordValue = passwordInput.value;
    let isValid = true;

    if (!username) {
      document.querySelector("#usernameError").textContent = "Enter your username or email.";
      isValid = false;
    }
    if (!passwordValue) {
      document.querySelector("#passwordError").textContent = "Enter your password.";
      isValid = false;
    }
    if (!isValid) {
      if (!username) usernameInput.focus();
      else passwordInput.focus();
      return;
    }

    const result = authenticate(username, passwordValue, document.querySelector("#rememberMe").checked);
    if (!result.ok) {
      const message = result.reason === "storage-unavailable"
        ? "This browser could not save the demo session. Check its storage settings and try again."
        : "The username or password is incorrect. Try a demo account below.";
      showLoginError(message);
      return;
    }

    currentUser = result.user;
    showWorkspace();
    if (window.location.hash !== "#dashboard") window.location.hash = "dashboard";
    renderWorkspace();
    showToast(`Signed in as ${roles[currentUser.roleId].label}.`);
  });

  renderDemoAccounts();
}

function renderNavigation(activePageId = "dashboard") {
  const pageList = getRoleNavigation(currentUser.roleId);
  renderRoleNavigation(navigation, pageList, activePageId);
}

function updateBreadcrumb(page) {
  const breadcrumbs = document.querySelector("#breadcrumbs");
  breadcrumbs.replaceChildren();
  const workspaceLabel = document.createElement("span");
  workspaceLabel.textContent = "Workspace";
  const divider = document.createElement("span");
  divider.className = "breadcrumb-separator";
  divider.textContent = "/";
  const currentLabel = document.createElement("strong");
  currentLabel.textContent = page.title;
  breadcrumbs.append(workspaceLabel, divider, currentLabel);
  document.title = `Al-Farouk ERP | ${page.title}`;
}

function formatActivityTime(isoDate) {
  if (!isoDate) return "Recent";
  return dateLabel(String(isoDate).slice(0, 10));
}

function getManagerDashboard(data) {
  const activeTenders = data.tenders.filter((entry) => !["awarded", "rejected"].includes(entry.status)).length;
  const pendingOrders = data.purchaseRequests.filter((entry) => entry.status !== "handed-over").length;
  const lowStockCount = data.inventoryItems.filter((entry) => entry.availableQuantity <= entry.minimumStock).length;
  const openDeliveries = data.deliveryOrders.filter((entry) => openStatuses.includes(entry.status)).length;
  const inTransitCount = data.deliveryOrders.filter((entry) => entry.status === "in-transit").length;
  const activeCustoms = data.externalShipments.filter((entry) => entry.clearanceStatus !== "cleared").length;

  const tenderReviewCount = data.tenders.filter((entry) => ["new", "under-review", "pricing"].includes(entry.status)).length;
  const purchaseFollowUpCount = pendingOrders;
  const warehouseCheckCount = data.inventoryReturns.filter((entry) => ["awaiting-receipt", "pending-inspection"].includes(entry.status)).length
    + data.stockAudits.filter((entry) => entry.status === "pending-adjustment").length
    + data.purchases.filter((entry) => entry.warehouseHandoverStatus === "pending").length;
  const deliveryPlanningCount = data.deliveryOrders.filter((entry) => ["ready", "assigned", "delayed"].includes(entry.status)).length;
  const queueMax = Math.max(4, tenderReviewCount, purchaseFollowUpCount, warehouseCheckCount, deliveryPlanningCount);

  const activities = data.activityHistory.slice(0, 5).map((event) => ({
    title: event.tenderId ? (data.tenders.find((t) => t.id === event.tenderId)?.tenderNumber || "Workflow") : "Workflow",
    detail: event.action,
    time: formatActivityTime(event.createdAt)
  }));

  return {
    ...dashboards.manager,
    isLive: true,
    subtitle: "Live operational counts across tenders, purchasing, warehouse stock, and delivery.",
    panelSubtitle: "Current open workload by operational area",
    sideSubtitle: "Latest recorded workflow events",
    metrics: [
      { label: "Active tenders", value: String(activeTenders), detail: `${data.tenders.length} total tenders`, icon: "▤" },
      { label: "Pending orders", value: String(pendingOrders), detail: `${data.purchaseOrders.length} supply orders`, icon: "⇄" },
      { label: "Stock items", value: String(data.inventoryItems.length), detail: `${lowStockCount} low or out of stock`, icon: "▦" },
      { label: "Pending deliveries", value: String(openDeliveries), detail: "Open delivery orders", icon: "➤" },
      { label: "Shipments in progress", value: String(inTransitCount + activeCustoms), detail: `${inTransitCount} in transit · ${activeCustoms} customs`, icon: "↗" },
      { label: "Operational activities", value: String(data.activityHistory.length), detail: "Recorded workflow events", icon: "◴" }
    ],
    queues: [
      { label: "Tender review", value: tenderReviewCount, max: queueMax, color: "" },
      { label: "Purchase follow-up", value: purchaseFollowUpCount, max: queueMax, color: "is-teal" },
      { label: "Warehouse checks", value: warehouseCheckCount, max: queueMax, color: "is-amber" },
      { label: "Delivery planning", value: deliveryPlanningCount, max: queueMax, color: "" }
    ],
    activities: activities.length ? activities : [{ title: "No activity yet", detail: "Workflow events will appear here as records change.", time: "—" }]
  };
}

function getRepresentativeDashboard(data, user) {
  const myRequests = data.purchaseRequests.filter((entry) => entry.assignedRepresentativeId === user.id);
  const myDeliveries = data.deliveryOrders.filter((entry) => entry.representativeId === user.id);
  const myDeliveryIds = new Set(myDeliveries.map((entry) => entry.id));
  const myOpenDeliveries = myDeliveries.filter((entry) => openStatuses.includes(entry.status));
  const myCompletedDeliveries = myDeliveries.filter((entry) => ["delivered", "partially-delivered"].includes(entry.status));
  const myPendingPurchases = myRequests.filter((entry) => entry.status !== "handed-over");
  const myComponentsCount = new Set(myRequests.map((entry) => entry.componentId)).size;
  const myReturns = data.inventoryReturns.filter((entry) => myDeliveryIds.has(entry.deliveryOrderId) || ["awaiting-receipt", "pending-inspection"].includes(entry.status));

  const collectPricingCount = myRequests.filter((entry) => ["assigned", "pricing"].includes(entry.status)).length;
  const prepareComponentsCount = myRequests.filter((entry) => ["offer-selected", "purchased"].includes(entry.status)).length;
  const confirmDeliveryCount = myDeliveries.filter((entry) => ["assigned", "in-transit"].includes(entry.status)).length;
  const followReturnsCount = myReturns.filter((entry) => ["awaiting-receipt", "pending-inspection"].includes(entry.status)).length;
  const queueMax = Math.max(4, collectPricingCount, prepareComponentsCount, confirmDeliveryCount, followReturnsCount);

  const myEvents = data.activityHistory
    .filter((event) => event.actorId === user.id || event.salesRepresentativeId === user.id)
    .slice(0, 5)
    .map((event) => ({
      title: event.purchaseRequestId ? (data.purchaseRequests.find((r) => r.id === event.purchaseRequestId)?.requestNumber || "Activity") : "Activity",
      detail: event.action,
      time: formatActivityTime(event.createdAt)
    }));

  return {
    ...dashboards.representative,
    isLive: true,
    subtitle: "Live assignments, purchasing requests, and delivery follow-up for your account.",
    panelSubtitle: "Your current open work queue",
    sideSubtitle: "Your recent recorded activity",
    metrics: [
      { label: "Assigned orders", value: String(myOpenDeliveries.length), detail: `${myDeliveries.length} total assigned deliveries`, icon: "▣" },
      { label: "Required components", value: String(myComponentsCount), detail: `Across ${myRequests.length} purchase requests`, icon: "▦" },
      { label: "Pending purchases", value: String(myPendingPurchases.length), detail: "Awaiting pricing, purchase, or handover", icon: "⇄" },
      { label: "Upcoming deliveries", value: String(myOpenDeliveries.length), detail: "Ready, assigned, or in transit", icon: "➤" },
      { label: "Completed deliveries", value: String(myCompletedDeliveries.length), detail: "Delivered or partially delivered", icon: "✓" },
      { label: "Returned products", value: String(myReturns.length), detail: "Open or linked return records", icon: "↩" }
    ],
    queues: [
      { label: "Collect factory pricing", value: collectPricingCount, max: queueMax, color: "" },
      { label: "Prepare components", value: prepareComponentsCount, max: queueMax, color: "is-teal" },
      { label: "Confirm delivery", value: confirmDeliveryCount, max: queueMax, color: "is-amber" },
      { label: "Follow up returns", value: followReturnsCount, max: queueMax, color: "" }
    ],
    activities: myEvents.length ? myEvents : [{ title: "No activity yet", detail: "Your purchasing and delivery updates will appear here.", time: "—" }]
  };
}

function getDashboard(roleId) {
  const data = getDeliveryData();
  if (roleId === "manager") return getManagerDashboard(data);
  if (roleId === "representative") return getRepresentativeDashboard(data, currentUser);
  return dashboards[roleId];
}

function renderNotifications(user) {
  const popover = document.querySelector("#notificationPopover");
  if (!popover || !user) return;
  const data = getDeliveryData();
  const alerts = [];

  if (user.roleId === "manager" || user.roleId === "owner") {
    const lowStock = data.inventoryItems.filter((item) => item.availableQuantity <= item.minimumStock);
    if (lowStock.length) alerts.push({ title: `${lowStock.length} low-stock item${lowStock.length === 1 ? "" : "s"}`, detail: "Available stock is at or below minimum level.", route: "stock-overview" });
    const overdueDeliveries = data.deliveryOrders.filter((delivery) => isOverdue(delivery));
    if (overdueDeliveries.length) alerts.push({ title: `${overdueDeliveries.length} overdue deliver${overdueDeliveries.length === 1 ? "y" : "ies"}`, detail: "Expected delivery date has passed.", route: user.roleId === "manager" ? "delivery-orders" : "delivery" });
    const pendingReturns = data.inventoryReturns.filter((entry) => ["awaiting-receipt", "pending-inspection"].includes(entry.status));
    if (pendingReturns.length && user.roleId === "manager") alerts.push({ title: `${pendingReturns.length} return${pendingReturns.length === 1 ? "" : "s"} awaiting warehouse action`, detail: "Pending receipt or inspection.", route: "returns-management" });
  }
  if (user.roleId === "representative") {
    const openReqs = data.purchaseRequests.filter((r) => r.assignedRepresentativeId === user.id && r.status !== "handed-over");
    if (openReqs.length) alerts.push({ title: `${openReqs.length} active purchase request${openReqs.length === 1 ? "" : "s"}`, detail: "Assigned requests awaiting completion.", route: "purchase-requests" });
    const openDel = data.deliveryOrders.filter((d) => d.representativeId === user.id && openStatuses.includes(d.status));
    if (openDel.length) alerts.push({ title: `${openDel.length} assigned deliver${openDel.length === 1 ? "y" : "ies"}`, detail: "Orders awaiting transit or confirmation.", route: "assigned-orders" });
  }
  if (user.roleId === "accountant" || user.roleId === "owner") {
    const accData = getAccountingData();
    const dueTotal = outstanding(accData);
    if (dueTotal > 0) alerts.push({ title: "Outstanding invoice balances", detail: `EGP ${dueTotal.toLocaleString("en-US", { maximumFractionDigits: 2 })} currently open.`, route: "outstanding-payments" });
    const pendingInv = data.purchaseInvoices.filter((inv) => inv.accountingStatus === "pending");
    if (pendingInv.length && user.roleId === "accountant") alerts.push({ title: `${pendingInv.length} purchase invoice${pendingInv.length === 1 ? "" : "s"} to review`, detail: "Awaiting accounting confirmation.", route: "purchase-invoices" });
  }

  const dot = document.querySelector("#notificationDot");
  if (dot) dot.hidden = alerts.length === 0;
  popover.replaceChildren();
  popover.append(createElement("div", "popover-title", "Notifications"));
  if (!alerts.length) {
    popover.append(createElement("p", "", "You’re all caught up."));
    popover.append(createElement("span", "muted-small", "No pending alerts for your role right now."));
    return;
  }
  for (const alert of alerts.slice(0, 5)) {
    const item = createElement("button", "menu-option");
    item.type = "button";
    item.style.textAlign = "left";
    item.style.display = "block";
    item.style.width = "100%";
    const title = createElement("strong", "", alert.title);
    title.style.display = "block";
    const detail = createElement("span", "muted-small", alert.detail);
    item.append(title, detail);
    item.addEventListener("click", () => {
      popover.hidden = true;
      document.querySelector("#notificationToggle")?.setAttribute("aria-expanded", "false");
      navigate(alert.route);
    });
    popover.append(item);
  }
}

function renderWorkspace() {
  const [rawPageId, rawQuery = ""] = window.location.hash.replace(/^#/, "").split("?");
  const pageId = rawPageId || "dashboard";
  const params = new URLSearchParams(rawQuery);
  if (!currentUser || !roles[currentUser.roleId]) {
    endSession();
    currentUser = null;
    showLogin();
    return;
  }

  if (!canAccessPage(currentUser.roleId, pageId)) {
    renderNavigation("dashboard");
    window.location.hash = "dashboard";
    showToast("That page is unavailable for your role. Showing your dashboard.");
    return;
  }

  const page = pageCatalog[pageId];
  showWorkspace();
  renderNavigation(pageId);
  renderNotifications(currentUser);
  updateBreadcrumb(page);
  navSearch.value = "";

  // Procurement also has a purchase-invoices page; the accountant gets the accounting version.
  const isAccountingPage = accountingPageIds.has(pageId) && (pageId !== "purchase-invoices" || currentUser.roleId === "accountant");
  const pageContext = { container: mainContent, pageId, params, user: currentUser, navigate, toast: showToast };

  if (pageId === "dashboard" && currentUser.roleId === "accountant") {
    renderAccountingPage({ ...pageContext, pageId: "accounting" });
  } else if (pageId === "dashboard" && currentUser.roleId === "owner") {
    renderFinancePage(pageContext);
  } else if (isAccountingPage) {
    renderAccountingPage(pageContext);
  } else if (reportPageIds.has(pageId)) {
    renderReportPage(pageContext);
  } else if (financePageIds.has(pageId)) {
    renderFinancePage(pageContext);
  } else if (pageId === "dashboard") {
    renderDashboard(mainContent, getDashboard(currentUser.roleId));
  } else if (tenderPageIds.has(pageId)) {
    renderTenderPage({ container: mainContent, pageId, params, user: currentUser, navigate, toast: showToast });
  } else if (procurementPageIds.has(pageId)) {
    renderProcurementPage({ container: mainContent, pageId, params, user: currentUser, navigate, toast: showToast });
  } else if (deliveryPageIds.has(pageId)) {
    renderDeliveryPage({ container: mainContent, pageId, params, user: currentUser, navigate, toast: showToast });
  } else if (inventoryPageIds.has(pageId)) {
    renderInventoryPage({ container: mainContent, pageId, params, user: currentUser, navigate, toast: showToast });
  } else {
    renderPlaceholder(mainContent, page);
  }
  appShell.classList.remove("mobile-nav-open");
}

function navigate(pageId, query = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null && String(value) !== "") search.set(key, String(value));
  }
  const suffix = search.toString();
  const nextHash = `#${suffix ? `${pageId}?${suffix}` : pageId}`;
  if (window.location.hash === nextHash) renderWorkspace();
  else window.location.hash = nextHash;
}

function initializeNavigation() {
  navigation.addEventListener("click", (event) => {
    const pageButton = event.target.closest("[data-route]");
    if (!pageButton) return;

    const pageId = pageButton.dataset.route;
    if (!canAccessPage(currentUser?.roleId, pageId)) {
      showToast("You do not have access to that page.");
      return;
    }
    window.location.hash = pageId;
  });

  window.addEventListener("hashchange", () => {
    if (!currentUser) return;
    renderWorkspace();
  });

  window.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !appShell.hidden) {
      event.preventDefault();
      navSearch.focus();
    }
  });
}

function initializeSearch() {
  navSearch.addEventListener("input", () => {
    const searchText = navSearch.value.trim().toLowerCase();
    let currentHeading = null;
    let headingHasVisiblePage = false;

    for (const item of navigation.children) {
      if (item.classList.contains("nav-section-label")) {
        if (currentHeading) currentHeading.hidden = !headingHasVisiblePage;
        currentHeading = item;
        headingHasVisiblePage = false;
        continue;
      }

      const matches = item.textContent.toLowerCase().includes(searchText);
      item.hidden = searchText !== "" && !matches;
      if (!item.hidden) headingHasVisiblePage = true;
    }
    if (currentHeading) currentHeading.hidden = !headingHasVisiblePage;
  });
}

function initializeSidebar() {
  document.querySelector("#sidebarToggle").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 760px)").matches) {
      appShell.classList.toggle("mobile-nav-open");
    } else {
      appShell.classList.toggle("sidebar-collapsed");
    }
  });
}

function initializeMenus() {
  const profileToggle = document.querySelector("#profileToggle");
  const profileMenu = document.querySelector("#profileMenu");
  const notificationToggle = document.querySelector("#notificationToggle");
  const notificationPopover = document.querySelector("#notificationPopover");

  profileToggle.addEventListener("click", () => {
    const open = profileMenu.hidden;
    profileMenu.hidden = !open;
    profileToggle.setAttribute("aria-expanded", String(open));
  });

  notificationToggle.addEventListener("click", () => {
    const open = notificationPopover.hidden;
    notificationPopover.hidden = !open;
    notificationToggle.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".profile-menu-anchor")) {
      profileMenu.hidden = true;
      profileToggle.setAttribute("aria-expanded", "false");
    }
    if (!event.target.closest("#notificationToggle") && !event.target.closest("#notificationPopover")) {
      notificationPopover.hidden = true;
      notificationToggle.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelector("#logoutButton").addEventListener("click", () => {
    endSession();
    currentUser = null;
    profileMenu.hidden = true;
    profileToggle.setAttribute("aria-expanded", "false");
    document.querySelector("#loginForm").reset();
    clearLoginErrors();
    showLogin();
    window.location.hash = "login";
    document.querySelector("#username").focus();
    showToast("You have signed out.");
  });
}

function startApplication() {
  initializeTheme();
  initializeLogin();
  initializeNavigation();
  initializeSearch();
  initializeSidebar();
  initializeMenus();

  currentUser = getCurrentUser();
  if (!currentUser) {
    showLogin();
    if (window.location.hash !== "#login") window.location.hash = "login";
    return;
  }

  renderWorkspace();
}

startApplication();
})();
