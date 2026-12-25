"use strict";
const common_vendor = require("../common/vendor.js");
const utils_time = require("./time.js");
const STORAGE_PREFIX = "ox_times_v1";
const META_KEY = `${STORAGE_PREFIX}:meta`;
const weekStorageKey = (mon) => `${STORAGE_PREFIX}:${mon}`;
function loadAll() {
  const meta = common_vendor.index.getStorageSync(META_KEY) || {};
  const all = {
    weeks: {},
    defaults: meta.defaults ?? {},
    target: meta.target ?? utils_time.DEFAULT_TARGET
  };
  try {
    const keys = common_vendor.index.getStorageInfoSync().keys;
    for (const k of keys) {
      if (k.startsWith(`${STORAGE_PREFIX}:`) && k !== META_KEY) {
        const v = common_vendor.index.getStorageSync(k);
        if (Array.isArray(v)) all.weeks[k.slice(STORAGE_PREFIX.length + 1)] = v;
      }
    }
  } catch (e) {
  }
  return all;
}
function saveAll(obj) {
  const weeks = obj.weeks ?? {};
  common_vendor.index.setStorageSync(META_KEY, {
    defaults: obj.defaults ?? {},
    target: obj.target ?? utils_time.DEFAULT_TARGET
  });
  for (const [mon, arr] of Object.entries(weeks)) {
    common_vendor.index.setStorageSync(weekStorageKey(mon), arr);
  }
  try {
    const keys = common_vendor.index.getStorageInfoSync().keys;
    for (const k of keys) {
      if (k.startsWith(`${STORAGE_PREFIX}:`) && k !== META_KEY) {
        const mon = k.slice(STORAGE_PREFIX.length + 1);
        if (!(mon in weeks)) common_vendor.index.removeStorageSync(k);
      }
    }
  } catch (e) {
  }
}
exports.loadAll = loadAll;
exports.saveAll = saveAll;
