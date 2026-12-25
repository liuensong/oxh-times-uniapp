// 纯计算函数：与 Chrome 扩展 popup.js 保持一致的计算规则

export const DEFAULT_START = "09:30";
export const DEFAULT_END = "18:30";
export const DEFAULT_TARGET = 11.0;

export function pad2(n) {
  return n.toString().padStart(2, "0");
}

export function timeToHour(t) {
  if (!t || !isValidTime(t)) return null;
  const [h, m] = t.split(":").map(Number);
  return h + m / 60;
}

export function timeToMinutes(t) {
  if (!t || !isValidTime(t)) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function hoursToMinutes(h) {
  const value = Number(h);
  return Number.isFinite(value) ? Math.trunc(value * 60) : 0;
}

export function hourToTime(h) {
  let total = hoursToMinutes(h);
  total = ((total % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

export function minutesToTime(minutes) {
  let total = Math.trunc(Number(minutes) || 0);
  total = ((total % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

// 必须为 4 位：小时 00~23、分钟 00~59
export function isValidTime(v) {
  const m = /^(\d{2}):(\d{2})$/.exec(v);
  if (!m) return false;
  return Number(m[1]) <= 23 && Number(m[2]) <= 59;
}

// 输入中只过滤非法字符；纯数字满 4 位才自动补冒号：0919 → 09:19
export function normalizeTime(raw) {
  const v = raw.trim();
  if (v.includes(":")) return v.replace(/[^\d:]/g, "");
  const digits = v.replace(/\D/g, "").slice(0, 4);
  return digits.length === 4 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

// 不足 4 位时前置补 0（失焦时执行）：930 → 09:30，19 → 00:19，9:30 → 09:30，09:3 → 09:03
export function padTime(raw) {
  const v = (raw ?? "").trim();
  if (!v) return v;
  if (v.includes(":")) {
    const [h = "", m = ""] = v.split(":");
    if (h.length > 2 || m.length > 2) return v;
    return `${h.padStart(2, "0")}:${m.padStart(2, "0")}`;
  }
  const digits = v.replace(/\D/g, "");
  if (!digits || digits.length > 4) return v;
  const d = digits.padStart(4, "0");
  return `${d.slice(0, 2)}:${d.slice(2)}`;
}

// 超出范围则置为范围内最大值：25:30 → 23:30，09:75 → 09:59
export function clampTime(v) {
  const m = /^(\d{2}):(\d{2})$/.exec(v ?? "");
  if (!m) return v;
  return `${pad2(Math.min(Number(m[1]), 23))}:${pad2(Math.min(Number(m[2]), 59))}`;
}

// ±分钟，自动进位/借位小时并跨天回绕：09:59 +1 → 10:00，00:00 -1 → 23:59
export function stepTime(v, deltaMin, base = DEFAULT_START) {
  let total;
  if (isValidTime(v)) {
    const [h, m] = v.split(":").map(Number);
    total = h * 60 + m;
  } else {
    total = timeToHour(base) * 60;
  }
  total = (((total + deltaMin) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

export function getMonday(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function dateKey(d) {
  const y = d.getFullYear();
  const m = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function weekKey(dateObj) {
  return dateKey(getMonday(dateObj));
}

export function weekDaysFromMonday(monStr) {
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

export function isoWeekInfo(monStr) {
  const [y, m, dd] = monStr.split("-").map(Number);
  const date = new Date(y, m - 1, dd);
  // ISO 8601 周数与周年：以周四所在年份为准
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNr = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNr + 3);
  return {
    year: target.getFullYear(),
    week: 1 + Math.round((target - firstThursday) / (7 * 24 * 3600 * 1000))
  };
}

// 默认上下班时间：start 参与计算；end 仅作预填显示，确认后才记录
export function getDefaults(all) {
  const d = all.defaults ?? {};
  const endUnset = d.end === undefined || d.end === null;
  return {
    start: clampTime(d.start) || DEFAULT_START,
    end: endUnset ? DEFAULT_END : (clampTime(d.end) || "")
  };
}

export function weekDataFor(all, monStr) {
  const def = getDefaults(all);
  return weekDaysFromMonday(monStr)
    .filter(x => !x.weekend)
    .map(x => {
      const stored = (all.weeks[monStr] ?? []).find(r => r.date === x.d);
      // touched 记录用户是否手动改过该格的上下班时间；
      // 旧数据没有该标记，一律视为已修改（固定值，不受默认值影响）
      const touched = stored
        ? (stored.touched ?? { start: true, end: true })
        : { start: false, end: false };
      const row = stored ?? { date: x.d, week: x.w, status: "normal" };
      return {
        ...row,
        touched,
        // 未修改过的格子跟随当前默认值；已修改的用存储值（超范围钳制到最大值）
        start: touched.start ? (clampTime(row.start) || def.start) : def.start,
        end: touched.end ? clampTime(row.end) : ""
      };
    });
}

// 小数点后最多 1 位：直接截断，不四舍五入（9.35 → 9.3）
export function limit1(v) {
  return Math.trunc(Number(v.toFixed(6)) * 10) / 10;
}

// 显示用：最多 1 位小数，末尾的 .0 省略：55.0 → 55
export function fmtHour(v) {
  return String(limit1(v));
}

export function durationParts(minutes) {
  const total = Math.max(0, Math.trunc(Number(minutes) || 0));
  const minuteValue = total % 60;
  return {
    hours: Math.floor(total / 60),
    hasMinutes: minuteValue > 0,
    minuteText: minuteValue > 0 ? pad2(minuteValue) : ""
  };
}

export function calcRow(row) {
  if (row.status === "halfLeave" || row.status === "leave") return null;
  const s = row.start || DEFAULT_START;
  const e = row.end;
  const startMinutes = timeToMinutes(s);
  const endMinutes = timeToMinutes(e);
  if (startMinutes == null || endMinutes == null) return null;
  let minutes = endMinutes - startMinutes;
  if (minutes < 0) minutes += 24 * 60; // 下班早于上班视为次日
  return minutes;
}
