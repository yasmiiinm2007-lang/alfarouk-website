// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};
const { demoAccounts } = window.ESTS;
const { readStorage, removeStorage, writeStorage } = window.ESTS;

const SESSION_KEY = "auth-session";

function makePublicUser(account) {
  return { id: account.id, username: account.username, fullName: account.fullName, roleId: account.roleId };
}

function authenticate(identifier, password, rememberMe = false) {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  const account = demoAccounts.find((item) => item.username.toLowerCase() === normalizedIdentifier && item.password === password);

  if (!account) return { ok: false, reason: "invalid-credentials" };

  const sessionUser = makePublicUser(account);
  const storageArea = rememberMe ? "local" : "session";
  removeStorage(SESSION_KEY, "local");
  removeStorage(SESSION_KEY, "session");

  if (!writeStorage(SESSION_KEY, sessionUser, storageArea)) {
    return { ok: false, reason: "storage-unavailable" };
  }

  return { ok: true, user: sessionUser };
}

function getCurrentUser() {
  return readStorage(SESSION_KEY, null, "session") || readStorage(SESSION_KEY, null, "local");
}

function endSession() {
  removeStorage(SESSION_KEY, "session");
  removeStorage(SESSION_KEY, "local");
}

function getDemoAccountByRole(roleId) {
  const account = demoAccounts.find((item) => item.roleId === roleId);
  return account ? { username: account.username, password: account.password } : null;
}

Object.assign(window.ESTS, { authenticate, getCurrentUser, endSession, getDemoAccountByRole });
})();
