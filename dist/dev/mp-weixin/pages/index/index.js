"use strict";
const common_vendor = require("../../common/vendor.js");
const utils_time = require("../../utils/time.js");
const utils_storage = require("../../utils/storage.js");
const common_assets = require("../../common/assets.js");
const STATUS = [
  { value: "normal", label: "正常" },
  { value: "halfLeave", label: "0.5天假" },
  { value: "leave", label: "1天假" }
];
const _sfc_main = {
  data() {
    return {
      year: (/* @__PURE__ */ new Date()).getFullYear(),
      currentWeekKey: utils_time.weekKey(/* @__PURE__ */ new Date()),
      todayStr: utils_time.dateKey(/* @__PURE__ */ new Date()),
      // 展示用行数据（含输入草稿与校验标记）
      rows: [],
      defStart: utils_time.DEFAULT_START,
      defEnd: utils_time.DEFAULT_END,
      targetStr: String(utils_time.DEFAULT_TARGET),
      statusLabels: STATUS.map((s) => s.label),
      // 全量数据缓存（loadAll 结果），供 stats 读取默认值
      allData: { weeks: {}, defaults: {}, target: utils_time.DEFAULT_TARGET },
      touchStartX: null,
      // 周切换动画方向：prev=滑入自左，next=滑入自右
      slideDir: "next",
      // 独立控制操作列显示，保留操作列原有样式
      hideOperationColumn: true
    };
  },
  computed: {
    weekLabel() {
      const info = utils_time.isoWeekInfo(this.currentWeekKey);
      return `${info.year}第${info.week}周`;
    },
    canNextWeek() {
      return this.currentWeekKey < utils_time.weekKey(/* @__PURE__ */ new Date());
    },
    targetNum() {
      return utils_time.limit1(Number(this.targetStr) || 0);
    },
    // 统计：与扩展 render() 的计算一致，内部统一使用分钟
    stats() {
      let totalMinutes = 0;
      let shouldCountDay = 0;
      let finishedDayCount = 0;
      let priorFinished = false;
      const dataRows = this.rows.filter((r) => !r.weekend);
      for (const row of dataRows) {
        const minutes = utils_time.calcRow(row);
        if (row.status === "halfLeave") shouldCountDay += 0.5;
        else if (row.status !== "leave") shouldCountDay += 1;
        if (minutes !== null) {
          totalMinutes += minutes;
          finishedDayCount += 1;
          priorFinished = true;
        } else if (row.status === "normal" && priorFinished) ;
      }
      const targetMinutes = utils_time.hoursToMinutes(this.targetNum);
      const totalTargetMinutes = targetMinutes * shouldCountDay;
      const avg = finishedDayCount > 0 ? totalMinutes / finishedDayCount / 60 : 0;
      return {
        totalMinutes,
        totalTargetMinutes,
        totalTargetDuration: utils_time.durationParts(totalTargetMinutes),
        totalDuration: utils_time.durationParts(totalMinutes),
        avg
      };
    }
  },
  onLoad() {
    this.refresh();
  },
  methods: {
    fmtHour: utils_time.fmtHour,
    // 重新读取存储并重建展示数据
    refresh() {
      const all = utils_storage.loadAll();
      this.allData = all;
      const def = utils_time.getDefaults(all);
      this.defStart = def.start;
      this.defEnd = def.end;
      this.targetStr = String(utils_time.limit1(Number(all.target ?? utils_time.DEFAULT_TARGET) || 0));
      const weekList = utils_time.weekDaysFromMonday(this.currentWeekKey);
      const weekData = utils_time.weekDataFor(all, this.currentWeekKey);
      const target = utils_time.limit1(Number(all.target ?? utils_time.DEFAULT_TARGET) || 0);
      const suggestableDates = /* @__PURE__ */ new Set();
      let priorFinished = false;
      weekData.forEach((row) => {
        const h = utils_time.calcRow(row);
        if (h !== null) priorFinished = true;
        else if (row.status === "normal" && priorFinished) suggestableDates.add(row.date);
      });
      const targetMinutes = utils_time.hoursToMinutes(target);
      const needRemain = targetMinutes * weekData.reduce((s, r) => {
        if (r.status === "halfLeave") return s + 0.5;
        if (r.status !== "leave") return s + 1;
        return s;
      }, 0) - weekData.reduce((s, r) => s + (utils_time.calcRow(r) ?? 0), 0);
      const suggestEndByDate = {};
      if (suggestableDates.size > 0 && needRemain > 0) {
        const perNeed = needRemain / suggestableDates.size;
        weekData.forEach((row) => {
          if (!suggestableDates.has(row.date)) return;
          const startMinutes = utils_time.timeToMinutes(row.start);
          if (startMinutes != null) {
            suggestEndByDate[row.date] = utils_time.minutesToTime(startMinutes + perNeed);
          }
        });
      }
      let di = 0;
      this.rows = weekList.map((day) => {
        if (day.weekend) {
          return { date: day.d, week: day.w, weekend: true };
        }
        const row = weekData[di++];
        const isSuggest = row.status === "normal" && !row.end && suggestableDates.has(row.date);
        const isDefEnd = row.status === "normal" && !row.end && !isSuggest && def.end;
        const h = utils_time.calcRow(row);
        return {
          date: row.date,
          week: row.week,
          weekend: false,
          status: row.status,
          // 选择器显示值：下班为空时展示预填（建议/默认），仅展示不写入存储
          start: row.start,
          end: row.end,
          endDisplay: isSuggest ? suggestEndByDate[row.date] : isDefEnd ? def.end : "",
          endIsSuggest: !!isSuggest,
          endIsDefault: !!isDefEnd,
          duration: h !== null ? utils_time.durationParts(h) : null
        };
      });
    },
    // ---- 行编辑 ----
    // 时间选择器选定即保存，并标记该格为手动修改（此后不再跟随默认值）
    pickTime(i, field, e) {
      const v = e.detail.value;
      this.saveRow(i, (stored) => {
        stored.touched = { ...stored.touched, [field]: true };
        stored[field] = v;
      });
    },
    changeStatus(i, e) {
      const status = STATUS[Number(e.detail.value)].value;
      this.saveRow(i, (stored) => {
        stored.status = status;
      });
    },
    resetRow(i) {
      this.saveRow(i, (stored) => {
        stored.start = this.defStart;
        stored.end = "";
        stored.status = "normal";
        stored.touched = { start: false, end: false };
      });
    },
    // 统一保存一行：读全量 → 改 → 写 → 刷新
    saveRow(i, mutate) {
      const all = utils_storage.loadAll();
      const weekArr = utils_time.weekDataFor(all, this.currentWeekKey);
      mutate(weekArr[i]);
      all.weeks[this.currentWeekKey] = weekArr;
      utils_storage.saveAll(all);
      this.refresh();
    },
    // ---- 默认时间 / 目标 ----
    onDefStartPick(e) {
      this.saveDefaults("start", e.detail.value || utils_time.DEFAULT_START);
    },
    onDefEndPick(e) {
      this.saveDefaults("end", e.detail.value);
    },
    saveDefaults(field, value) {
      const all = utils_storage.loadAll();
      all.defaults = { ...utils_time.getDefaults(all), [field]: value };
      utils_storage.saveAll(all);
      this.refresh();
    },
    onTargetInput(e) {
      const m = /^(\d*)(?:\.(\d?))?/.exec(e.detail.value);
      if (m) this.targetStr = m[2] !== void 0 ? `${m[1]}.${m[2]}` : m[1];
    },
    commitTarget() {
      let t = Number(this.targetStr);
      if (isNaN(t) || t < 0) t = 0;
      if (t > 24) t = 24;
      t = utils_time.limit1(t);
      this.targetStr = String(t);
      const all = utils_storage.loadAll();
      all.target = t;
      utils_storage.saveAll(all);
      this.refresh();
    },
    // ---- 周切换 ----
    parseWeekKey(k) {
      const [y, m, dd] = k.split("-").map(Number);
      return new Date(y, m - 1, dd);
    },
    prevWeek() {
      const d = this.parseWeekKey(this.currentWeekKey);
      d.setDate(d.getDate() - 7);
      this.slideDir = "prev";
      this.currentWeekKey = utils_time.weekKey(d);
      this.refresh();
    },
    nextWeek() {
      const d = this.parseWeekKey(this.currentWeekKey);
      d.setDate(d.getDate() + 7);
      const next = utils_time.weekKey(d);
      if (next > utils_time.weekKey(/* @__PURE__ */ new Date())) return;
      this.slideDir = "next";
      this.currentWeekKey = next;
      this.refresh();
    },
    // ---- 左右滑动切换周 ----
    onTouchStart(e) {
      var _a;
      const t = (_a = e.changedTouches) == null ? void 0 : _a[0];
      if (t) this.touchStartX = t.clientX;
    },
    onTouchEnd(e) {
      var _a;
      const t = (_a = e.changedTouches) == null ? void 0 : _a[0];
      if (!t || this.touchStartX == null) return;
      const dx = t.clientX - this.touchStartX;
      this.touchStartX = null;
      if (Math.abs(dx) < 60) return;
      if (dx < 0) this.nextWeek();
      else this.prevWeek();
    },
    resetWeek() {
      common_vendor.index.showModal({
        title: "重置本周",
        content: "确认重置本周数据？此操作不可撤销。",
        success: (res) => {
          if (!res.confirm) return;
          const all = utils_storage.loadAll();
          delete all.weeks[this.currentWeekKey];
          utils_storage.saveAll(all);
          this.refresh();
        }
      });
    },
    // ---- 状态显示 ----
    statusIndex(v) {
      return Math.max(0, STATUS.findIndex((s) => s.value === v));
    },
    statusLabel(v) {
      return (STATUS.find((s) => s.value === v) ?? STATUS[0]).label;
    },
    statusClass(v) {
      if (v === "halfLeave") return "status-halfLeave";
      if (v === "leave") return "status-leave";
      return "";
    }
  }
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return common_vendor.e({
    a: common_assets._imports_0,
    b: common_vendor.o((...args) => $options.prevWeek && $options.prevWeek(...args)),
    c: common_vendor.t($options.weekLabel),
    d: !$options.canNextWeek ? 1 : "",
    e: common_vendor.o((...args) => $options.nextWeek && $options.nextWeek(...args)),
    f: common_vendor.o((...args) => $options.resetWeek && $options.resetWeek(...args)),
    g: common_vendor.t($data.defStart),
    h: $data.defStart,
    i: common_vendor.o((...args) => $options.onDefStartPick && $options.onDefStartPick(...args)),
    j: common_vendor.t($data.defEnd || "未设"),
    k: !$data.defEnd ? 1 : "",
    l: $data.defEnd || "18:30",
    m: common_vendor.o((...args) => $options.onDefEndPick && $options.onDefEndPick(...args)),
    n: $data.targetStr,
    o: common_vendor.o((...args) => $options.onTargetInput && $options.onTargetInput(...args)),
    p: common_vendor.o((...args) => $options.commitTarget && $options.commitTarget(...args)),
    q: common_vendor.n({
      "col-hours-expanded": $data.hideOperationColumn
    }),
    r: common_vendor.n({
      "col-op-hidden": $data.hideOperationColumn
    }),
    s: common_vendor.f($data.rows, (row, i, i0) => {
      return common_vendor.e({
        a: common_vendor.t(row.date),
        b: common_vendor.t(row.week),
        c: !row.weekend
      }, !row.weekend ? common_vendor.e({
        d: common_vendor.t(row.start),
        e: row.start,
        f: common_vendor.o((e) => $options.pickTime(i, "start", e), row.date),
        g: common_vendor.t(row.end || row.endDisplay || "选择"),
        h: !row.end && row.endIsSuggest ? 1 : "",
        i: !row.end && row.endIsDefault ? 1 : "",
        j: !row.end && !row.endDisplay ? 1 : "",
        k: row.end || row.endDisplay || "18:30",
        l: common_vendor.o((e) => $options.pickTime(i, "end", e), row.date),
        m: common_vendor.t($options.statusLabel(row.status)),
        n: common_vendor.n($options.statusClass(row.status)),
        o: $data.statusLabels,
        p: $options.statusIndex(row.status),
        q: common_vendor.o((e) => $options.changeStatus(i, e), row.date),
        r: row.duration
      }, row.duration ? common_vendor.e({
        s: common_vendor.t(row.duration.hours),
        t: row.duration.hasMinutes
      }, row.duration.hasMinutes ? {
        v: common_vendor.t(row.duration.minuteText)
      } : {}) : {}, {
        w: common_vendor.n({
          "col-hours-expanded": $data.hideOperationColumn
        }),
        x: common_vendor.o(($event) => $options.resetRow(i), row.date),
        y: common_vendor.n({
          "col-op-hidden": $data.hideOperationColumn
        })
      }) : {}, {
        z: row.date,
        A: row.date === $data.todayStr ? 1 : "",
        B: row.weekend ? 1 : ""
      });
    }),
    t: $data.currentWeekKey,
    v: common_vendor.n($data.slideDir === "prev" ? "anim-prev" : "anim-next"),
    w: common_vendor.t($options.stats.totalTargetDuration.hours),
    x: $options.stats.totalTargetDuration.hasMinutes
  }, $options.stats.totalTargetDuration.hasMinutes ? {
    y: common_vendor.t($options.stats.totalTargetDuration.minuteText)
  } : {}, {
    z: common_vendor.t($options.stats.totalDuration.hours),
    A: $options.stats.totalDuration.hasMinutes
  }, $options.stats.totalDuration.hasMinutes ? {
    B: common_vendor.t($options.stats.totalDuration.minuteText)
  } : {}, {
    C: common_vendor.n($options.stats.totalMinutes >= $options.stats.totalTargetMinutes ? "text-green" : "text-red"),
    D: common_vendor.t($options.fmtHour($options.stats.avg)),
    E: common_vendor.n($options.stats.avg >= $options.targetNum ? "text-green" : "text-red"),
    F: common_vendor.t($data.year),
    G: common_vendor.o((...args) => $options.onTouchStart && $options.onTouchStart(...args)),
    H: common_vendor.o((...args) => $options.onTouchEnd && $options.onTouchEnd(...args))
  });
}
const MiniProgramPage = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-83a5a03c"]]);
wx.createPage(MiniProgramPage);
