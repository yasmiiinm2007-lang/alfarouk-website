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
const { getInventoryData } = window.ERP;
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

// Two manager cards show real counts. Other dashboard values are still samples.
function getDashboard(roleId) {
  const dashboard = dashboards[roleId];
  if (roleId !== "manager") return dashboard;
  const data = getInventoryData();
  const openDeliveries = data.deliveryOrders.filter((entry) => ["ready", "assigned", "in-transit", "delayed"].includes(entry.status)).length;
  const realValues = {
    "Stock items": { value: String(data.inventoryItems.length), detail: "Products in the inventory register" },
    "Pending deliveries": { value: String(openDeliveries), detail: "Open delivery orders" }
  };
  const metrics = dashboard.metrics.map((metric) => ({ ...metric, ...realValues[metric.label] }));
  return { ...dashboard, metrics };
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
