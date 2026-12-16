// Shared names live in window.ESTS, so index.html works without a server.
(() => {
"use strict";
window.ESTS = window.ESTS || {};

const STORAGE_PREFIX = "electronicsSupplyTenderSystem";

function makeStorageKey(key) {
  return `${STORAGE_PREFIX}:${key}`;
}

function getStorageArea(areaName) {
  return areaName === "session" ? sessionStorage : localStorage;
}

function readStorage(key, fallbackValue = null, areaName = "local") {
  try {
    const savedValue = getStorageArea(areaName).getItem(makeStorageKey(key));
    return savedValue === null ? fallbackValue : JSON.parse(savedValue);
  } catch (error) {
    console.warn(`Could not read local storage key "${key}".`, error);
    return fallbackValue;
  }
}

function writeStorage(key, value, areaName = "local") {
  try {
    getStorageArea(areaName).setItem(makeStorageKey(key), JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(`Could not save local storage key "${key}".`, error);
    return false;
  }
}

function removeStorage(key, areaName = "local") {
  try {
    getStorageArea(areaName).removeItem(makeStorageKey(key));
    return true;
  } catch (error) {
    console.warn(`Could not remove local storage key "${key}".`, error);
    return false;
  }
}

function createId(prefix = "record") {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}_${timePart}_${randomPart}`;
}

// Today's date on this computer as "YYYY-MM-DD". toISOString() alone would use UTC, not local time.
function localToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

Object.assign(window.ESTS, { readStorage, writeStorage, removeStorage, createId, localToday });
})();
