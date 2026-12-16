// 存储：每周一个 key，键名与 Chrome 扩展一致，便于将来数据互通
import { DEFAULT_TARGET, getDefaults, clampTime } from "./time.js";

export const STORAGE_PREFIX = "ox_times_v1";
export const META_KEY = `${STORAGE_PREFIX}:meta`;
const weekStorageKey = mon => `${STORAGE_PREFIX}:${mon}`;

// uni.setStorageSync 不支持包含 ":" 的复杂键？实际支持任意字符串 key，直接使用
export function loadAll() {
  const meta = uni.getStorageSync(META_KEY) || {};
  const all = {
    weeks: {},
    defaults: meta.defaults ?? {},
    target: meta.target ?? DEFAULT_TARGET
  };
  try {
    const keys = uni.getStorageInfoSync().keys;
    for (const k of keys) {
      if (k.startsWith(`${STORAGE_PREFIX}:`) && k !== META_KEY) {
        const v = uni.getStorageSync(k);
        if (Array.isArray(v)) all.weeks[k.slice(STORAGE_PREFIX.length + 1)] = v;
      }
    }
  } catch (e) {
    // getStorageInfoSync 失败时忽略周数据
  }
  return all;
}

export function saveAll(obj) {
  const weeks = obj.weeks ?? {};
  uni.setStorageSync(META_KEY, {
    defaults: obj.defaults ?? {},
    target: obj.target ?? DEFAULT_TARGET
  });
  for (const [mon, arr] of Object.entries(weeks)) {
    uni.setStorageSync(weekStorageKey(mon), arr);
  }
  // 删除 weeks 中已不存在的周（如重置本周），避免残留脏数据
  try {
    const keys = uni.getStorageInfoSync().keys;
    for (const k of keys) {
      if (k.startsWith(`${STORAGE_PREFIX}:`) && k !== META_KEY) {
        const mon = k.slice(STORAGE_PREFIX.length + 1);
        if (!(mon in weeks)) uni.removeStorageSync(k);
      }
    }
  } catch (e) {
    // 清理失败可忽略
  }
}
