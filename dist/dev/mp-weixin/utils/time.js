"use strict";
const DEFAULT_START = "09:30";
const DEFAULT_END = "18:30";
const DEFAULT_TARGET = 11;
function pad2(n) {
  return n.toString().padStart(2, "0");
}
function timeToMinutes(t) {
  if (!t || !isValidTime(t)) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function hoursToMinutes(h) {
  const value = Number(h);
  return Number.isFinite(value) ? Math.trunc(value * 60) : 0;
}
function minutesToTime(minutes) {
  let total = Math.trunc(Number(minutes) || 0);
  total = (total % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}
function isValidTime(v) {
  const m = /^(\d{2}):(\d{2})$/.exec(v);
  if (!m) return false;
  return Number(m[1]) <= 23 && Number(m[2]) <= 59;
}
function clampTime(v) {
  const m = /^(\d{2}):(\d{2})$/.exec(v ?? "");
  if (!m) return v;
  return `${pad2(Math.min(Number(m[1]), 23))}:${pad2(Math.min(Number(m[2]), 59))}`;
}
function getMonday(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}
function dateKey(d) {
  const y = d.getFullYear();
  const m = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function weekKey(dateObj) {
  return dateKey(getMonday(dateObj));
}
function weekDaysFromMonday(monStr) {
  const [y, m, dd] = monStr.split("-").map(Number);
  const monday = new Date(y, m - 1, dd);
  const list = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + i);
    const w = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][i];
    list.push({ d: dateKey(dt), w, weekend: i >= 5 });
  }
  return list;
}
function isoWeekInfo(monStr) {
  const [y, m, dd] = monStr.split("-").map(Number);
  const date = new Date(y, m - 1, dd);
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNr = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNr + 3);
  return {
    year: target.getFullYear(),
    week: 1 + Math.round((target - firstThursday) / (7 * 24 * 3600 * 1e3))
  };
}
function getDefaults(all) {
  const d = all.defaults ?? {};
  const endUnset = d.end === void 0 || d.end === null;
  return {
    start: clampTime(d.start) || DEFAULT_START,
    end: endUnset ? DEFAULT_END : clampTime(d.end) || ""
  };
}
function weekDataFor(all, monStr) {
  const def = getDefaults(all);
  return weekDaysFromMonday(monStr).filter((x) => !x.weekend).map((x) => {
    const stored = (all.weeks[monStr] ?? []).find((r) => r.date === x.d);
    const touched = stored ? stored.touched ?? { start: true, end: true } : { start: false, end: false };
    const row = stored ?? { date: x.d, week: x.w, status: "normal" };
    return {
      ...row,
      touched,
      // 未修改过的格子跟随当前默认值；已修改的用存储值（超范围钳制到最大值）
      start: touched.start ? clampTime(row.start) || def.start : def.start,
      end: touched.end ? clampTime(row.end) : ""
    };
  });
}
function limit1(v) {
  return Math.trunc(Number(v.toFixed(6)) * 10) / 10;
}
function fmtHour(v) {
  return String(limit1(v));
}
function durationParts(minutes) {
  const total = Math.max(0, Math.trunc(Number(minutes) || 0));
  const minuteValue = total % 60;
  return {
    hours: Math.floor(total / 60),
    hasMinutes: minuteValue > 0,
    minuteText: minuteValue > 0 ? pad2(minuteValue) : ""
  };
}
function calcRow(row) {
  if (row.status === "halfLeave" || row.status === "leave") return null;
  const s = row.start || DEFAULT_START;
  const e = row.end;
  const startMinutes = timeToMinutes(s);
  const endMinutes = timeToMinutes(e);
  if (startMinutes == null || endMinutes == null) return null;
  let minutes = endMinutes - startMinutes;
  if (minutes < 0) minutes += 24 * 60;
  return minutes;
}
exports.DEFAULT_END = DEFAULT_END;
exports.DEFAULT_START = DEFAULT_START;
exports.DEFAULT_TARGET = DEFAULT_TARGET;
exports.calcRow = calcRow;
exports.dateKey = dateKey;
exports.durationParts = durationParts;
exports.fmtHour = fmtHour;
exports.getDefaults = getDefaults;
exports.hoursToMinutes = hoursToMinutes;
exports.isoWeekInfo = isoWeekInfo;
exports.limit1 = limit1;
exports.minutesToTime = minutesToTime;
exports.timeToMinutes = timeToMinutes;
exports.weekDataFor = weekDataFor;
exports.weekDaysFromMonday = weekDaysFromMonday;
exports.weekKey = weekKey;
