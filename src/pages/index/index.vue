<template>
  <view class="page" @touchstart="onTouchStart" @touchend="onTouchEnd">
    <!-- 页头标题：左对齐，下方渐变线条分割 -->
    <view class="app-header">
      <image class="app-icon" src="/static/icon.png" mode="aspectFit" />
      <text class="app-name-cn">牛马工时小助手</text>
      <text class="app-name-sep">|</text>
      <text class="app-name-en">OXH TIMES</text>
    </view>

    <!-- 顶部：周切换 -->
    <view class="ctrl-bar">
      <button class="week-nav" @tap="prevWeek">‹</button>
      <text class="week-label">{{ weekLabel }}</text>
      <button class="week-nav" :class="{ disabled: !canNextWeek }" @tap="nextWeek">›</button>
      <view class="spacer" />
      <button class="mini-btn" @tap="resetWeek">重置本周</button>
    </view>

    <!-- 设置：控件在上，标题在下，三项横排 -->
    <view class="settings">
      <view class="setting-item">
        <picker mode="time" :value="defStart" @change="onDefStartPick">
          <view class="time-btn">{{ defStart }}</view>
        </picker>
        <text class="setting-label">默认上班</text>
      </view>
      <view class="setting-item">
        <picker mode="time" :value="defEnd || '18:30'" @change="onDefEndPick">
          <view class="time-btn" :class="{ 'is-empty': !defEnd }">{{ defEnd || "未设" }}</view>
        </picker>
        <text class="setting-label">默认下班</text>
      </view>
      <view class="setting-item">
        <input
          class="target-input"
          :value="targetStr"
          type="digit"
          @input="onTargetInput"
          @blur="commitTarget"
        />
        <text class="setting-label">目标日均工时</text>
      </view>
    </view>

    <!-- 周内容：切换周时按滑动方向滑入 -->
    <view :key="currentWeekKey" class="week-anim" :class="slideDir === 'prev' ? 'anim-prev' : 'anim-next'">
      <!-- 列头：上班 | 下班 | 状态 | 工时 | 操作（吸附在列表顶部，跨卡片对齐） -->
      <view class="day-head">
      <view class="day-cols">
        <text class="col-label col-time">上班</text>
        <text class="col-label col-time">下班</text>
        <text class="col-label col-status">状态</text>
        <text :class="['col-label', 'col-hours', { 'col-hours-expanded': hideOperationColumn }]">工时</text>
        <text :class="['col-label', 'col-op', { 'col-op-hidden': hideOperationColumn }]">操作</text>
      </view>
    </view>

    <!-- 每日卡片：行1 = 日期/星期；行2 = 上班 · 下班 · 状态 · 工时 · 操作 -->
    <view class="day-list">
      <view
        v-for="(row, i) in rows"
        :key="row.date"
        class="day-card"
        :class="{ today: row.date === todayStr, weekend: row.weekend }"
      >
        <!-- 行1：日期 / 星期（周末仅保留卡片标题） -->
        <view class="day-top">
          <text class="day-date">{{ row.date }}</text>
          <text class="day-week">{{ row.week }}</text>
        </view>

        <template v-if="!row.weekend">
          <!-- 行2：上班 · 下班 · 状态 · 工时 · 操作 -->
          <view class="day-cols">
            <view class="col col-time">
              <picker mode="time" :value="row.start" @change="e => pickTime(i, 'start', e)">
                <view class="time-btn">{{ row.start }}</view>
              </picker>
            </view>
            <view class="col col-time">
              <!-- 未填时显示建议（绿）/默认（蓝）时间，仅预填展示，不写入存储不计入工时 -->
              <picker mode="time" :value="row.end || row.endDisplay || '18:30'" @change="e => pickTime(i, 'end', e)">
                <view
                  class="time-btn"
                  :class="{ 'is-suggest': !row.end && row.endIsSuggest, 'is-default': !row.end && row.endIsDefault, 'is-empty': !row.end && !row.endDisplay }"
                >
                  {{ row.end || row.endDisplay || "选择" }}
                </view>
              </picker>
            </view>
            <view class="col col-status">
              <picker
                mode="selector"
                :range="statusLabels"
                :value="statusIndex(row.status)"
                @change="e => changeStatus(i, e)"
              >
                <view class="status-chip" :class="statusClass(row.status)">
                  <text>{{ statusLabel(row.status) }}</text>
                  <text class="caret">▾</text>
                </view>
              </picker>
            </view>
            <view :class="['col', 'col-hours', { 'col-hours-expanded': hideOperationColumn }]">
              <text v-if="row.duration" class="hours-val">
                <text class="duration-number">{{ row.duration.hours }}</text>
                <text class="duration-unit">时</text>
                <template v-if="row.duration.hasMinutes">
                  <text class="duration-number">{{ row.duration.minuteText }}</text>
                  <text class="duration-unit">分</text>
                </template>
              </text>
              <text v-else class="hours-val">-</text>
            </view>
            <view :class="['col', 'col-op', { 'col-op-hidden': hideOperationColumn }]">
              <text class="row-reset" @tap="resetRow(i)">重置</text>
            </view>
          </view>
        </template>
      </view>
    </view>
    </view>

    <!-- 统计：数字在上，标题在下 -->
    <view class="stat-grid">
      <view class="stat-item">
        <view class="stat-value duration-value">
          <text class="duration-number">{{ stats.totalTargetDuration.hours }}</text>
          <text class="duration-unit">时</text>
          <template v-if="stats.totalTargetDuration.hasMinutes">
            <text class="duration-number">{{ stats.totalTargetDuration.minuteText }}</text>
            <text class="duration-unit">分</text>
          </template>
        </view>
        <text class="stat-label">目标总工时</text>
      </view>
      <view class="stat-item">
        <view class="stat-value duration-value" :class="stats.totalMinutes >= stats.totalTargetMinutes ? 'text-green' : 'text-red'">
          <text class="duration-number">{{ stats.totalDuration.hours }}</text>
          <text class="duration-unit">时</text>
          <template v-if="stats.totalDuration.hasMinutes">
            <text class="duration-number">{{ stats.totalDuration.minuteText }}</text>
            <text class="duration-unit">分</text>
          </template>
        </view>
        <text class="stat-label">已累计工时</text>
      </view>
      <view class="stat-item">
        <view class="stat-value duration-value" :class="stats.avg >= targetNum ? 'text-green' : 'text-red'">
          <text class="duration-number">{{ fmtHour(stats.avg) }}</text>
          <text class="duration-unit">小时</text>
        </view>
        <text class="stat-label">当前日均工时</text>
      </view>
    </view>

    <!-- 底部 -->
    <view class="footer">
      <text>© {{ year }} liuns · OXH TIMES · v1.0.3</text>
    </view>
  </view>
</template>

<script>
import {
  DEFAULT_START, DEFAULT_END, DEFAULT_TARGET,
  timeToMinutes, hoursToMinutes, minutesToTime,
  dateKey, weekKey, weekDaysFromMonday, isoWeekInfo, getDefaults, weekDataFor,
  limit1, fmtHour, durationParts, calcRow
} from "@/utils/time.js";
import { loadAll, saveAll } from "@/utils/storage.js";

const STATUS = [
  { value: "normal", label: "正常" },
  { value: "halfLeave", label: "0.5天假" },
  { value: "leave", label: "1天假" }
];

export default {
  data() {
    return {
      year: new Date().getFullYear(),
      currentWeekKey: weekKey(new Date()),
      todayStr: dateKey(new Date()),
      // 展示用行数据（含输入草稿与校验标记）
      rows: [],
      defStart: DEFAULT_START,
      defEnd: DEFAULT_END,
      targetStr: String(DEFAULT_TARGET),
      statusLabels: STATUS.map(s => s.label),
      // 全量数据缓存（loadAll 结果），供 stats 读取默认值
      allData: { weeks: {}, defaults: {}, target: DEFAULT_TARGET },
      touchStartX: null,
      // 周切换动画方向：prev=滑入自左，next=滑入自右
      slideDir: "next",
      // 独立控制操作列显示，保留操作列原有样式
      hideOperationColumn: true
    };
  },

  computed: {
    weekLabel() {
      const info = isoWeekInfo(this.currentWeekKey);
      return `${info.year}第${info.week}周`;
    },
    canNextWeek() {
      return this.currentWeekKey < weekKey(new Date());
    },
    targetNum() {
      return limit1(Number(this.targetStr) || 0);
    },
    // 统计：与扩展 render() 的计算一致，内部统一使用分钟
    stats() {
      let totalMinutes = 0;
      let shouldCountDay = 0;
      let finishedDayCount = 0;
      const suggestable = [];
      let priorFinished = false;
      const dataRows = this.rows.filter(r => !r.weekend);
      for (const row of dataRows) {
        const minutes = calcRow(row);
        if (row.status === "halfLeave") shouldCountDay += 0.5;
        else if (row.status !== "leave") shouldCountDay += 1;
        if (minutes !== null) {
          totalMinutes += minutes;
          finishedDayCount += 1;
          priorFinished = true;
        } else if (row.status === "normal" && priorFinished) {
          suggestable.push(row);
        }
      }
      const targetMinutes = hoursToMinutes(this.targetNum);
      const totalTargetMinutes = targetMinutes * shouldCountDay;
      const avg = finishedDayCount > 0 ? totalMinutes / finishedDayCount / 60 : 0;
      return {
        totalMinutes,
        totalTargetMinutes,
        totalTargetDuration: durationParts(totalTargetMinutes),
        totalDuration: durationParts(totalMinutes),
        avg
      };
    }
  },

  onLoad() {
    this.refresh();
  },

  methods: {
    fmtHour,

    // 重新读取存储并重建展示数据
    refresh() {
      const all = loadAll();
      this.allData = all;
      const def = getDefaults(all);
      this.defStart = def.start;
      this.defEnd = def.end;
      this.targetStr = String(limit1(Number(all.target ?? DEFAULT_TARGET) || 0));
      const weekList = weekDaysFromMonday(this.currentWeekKey);
      const weekData = weekDataFor(all, this.currentWeekKey);
      const target = limit1(Number(all.target ?? DEFAULT_TARGET) || 0);
      // 每周独立计算：本周内前面有完整工时记录时，后续未填的工作日才显示建议
      const suggestableDates = new Set();
      let priorFinished = false;
      weekData.forEach(row => {
        const h = calcRow(row);
        if (h !== null) priorFinished = true;
        else if (row.status === "normal" && priorFinished) suggestableDates.add(row.date);
      });
      const targetMinutes = hoursToMinutes(target);
      const needRemain = targetMinutes * weekData.reduce((s, r) => {
        if (r.status === "halfLeave") return s + 0.5;
        if (r.status !== "leave") return s + 1;
        return s;
      }, 0) - weekData.reduce((s, r) => s + (calcRow(r) ?? 0), 0);
      const suggestEndByDate = {};
      if (suggestableDates.size > 0 && needRemain > 0) {
        const perNeed = needRemain / suggestableDates.size;
        weekData.forEach(row => {
          if (!suggestableDates.has(row.date)) return;
          const startMinutes = timeToMinutes(row.start);
          if (startMinutes != null) {
            suggestEndByDate[row.date] = minutesToTime(startMinutes + perNeed);
          }
        });
      }

      let di = 0;
      this.rows = weekList.map(day => {
        if (day.weekend) {
          // 周末：完整展示但灰色只读，跟随默认上下班时间
          return { date: day.d, week: day.w, weekend: true };
        }
        const row = weekData[di++];
        const isSuggest = row.status === "normal" && !row.end && suggestableDates.has(row.date);
        const isDefEnd = row.status === "normal" && !row.end && !isSuggest && def.end;
        const h = calcRow(row);
        return {
          date: row.date,
          week: row.week,
          weekend: false,
          status: row.status,
          // 选择器显示值：下班为空时展示预填（建议/默认），仅展示不写入存储
          start: row.start,
          end: row.end,
          endDisplay: isSuggest ? suggestEndByDate[row.date] : (isDefEnd ? def.end : ""),
          endIsSuggest: !!isSuggest,
          endIsDefault: !!isDefEnd,
          duration: h !== null ? durationParts(h) : null
        };
      });
    },

    // ---- 行编辑 ----
    // 时间选择器选定即保存，并标记该格为手动修改（此后不再跟随默认值）
    pickTime(i, field, e) {
      const v = e.detail.value;
      this.saveRow(i, stored => {
        stored.touched = { ...stored.touched, [field]: true };
        stored[field] = v;
      });
    },

    changeStatus(i, e) {
      const status = STATUS[Number(e.detail.value)].value;
      this.saveRow(i, stored => { stored.status = status; });
    },

    resetRow(i) {
      this.saveRow(i, stored => {
        stored.start = this.defStart;
        stored.end = "";
        stored.status = "normal";
        // 重置后视为未修改，后续继续跟随默认上下班时间
        stored.touched = { start: false, end: false };
      });
    },

    // 统一保存一行：读全量 → 改 → 写 → 刷新
    saveRow(i, mutate) {
      const all = loadAll();
      const weekArr = weekDataFor(all, this.currentWeekKey);
      mutate(weekArr[i]);
      all.weeks[this.currentWeekKey] = weekArr;
      saveAll(all);
      this.refresh();
    },

    // ---- 默认时间 / 目标 ----
    onDefStartPick(e) {
      this.saveDefaults("start", e.detail.value || DEFAULT_START);
    },
    onDefEndPick(e) {
      this.saveDefaults("end", e.detail.value);
    },
    saveDefaults(field, value) {
      const all = loadAll();
      all.defaults = { ...getDefaults(all), [field]: value };
      saveAll(all);
      this.refresh();
    },
    onTargetInput(e) {
      // 小数点后仅允许 1 位：多余位数直接截掉
      const m = /^(\d*)(?:\.(\d?))?/.exec(e.detail.value);
      if (m) this.targetStr = m[2] !== undefined ? `${m[1]}.${m[2]}` : m[1];
    },
    commitTarget() {
      let t = Number(this.targetStr);
      if (isNaN(t) || t < 0) t = 0;
      if (t > 24) t = 24;
      t = limit1(t);
      this.targetStr = String(t);
      const all = loadAll();
      all.target = t;
      saveAll(all);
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
      this.currentWeekKey = weekKey(d);
      this.refresh();
    },
    nextWeek() {
      const d = this.parseWeekKey(this.currentWeekKey);
      d.setDate(d.getDate() + 7);
      const next = weekKey(d);
      // 不能翻到未来周
      if (next > weekKey(new Date())) return;
      this.slideDir = "next";
      this.currentWeekKey = next;
      this.refresh();
    },

    // ---- 左右滑动切换周 ----
    onTouchStart(e) {
      const t = e.changedTouches?.[0];
      if (t) this.touchStartX = t.clientX;
    },
    onTouchEnd(e) {
      const t = e.changedTouches?.[0];
      if (!t || this.touchStartX == null) return;
      const dx = t.clientX - this.touchStartX;
      this.touchStartX = null;
      // 横向滑动超过 60px 才切换，避免误触
      if (Math.abs(dx) < 60) return;
      if (dx < 0) this.nextWeek();
      else this.prevWeek();
    },
    resetWeek() {
      uni.showModal({
        title: "重置本周",
        content: "确认重置本周数据？此操作不可撤销。",
        success: res => {
          if (!res.confirm) return;
          const all = loadAll();
          delete all.weeks[this.currentWeekKey];
          saveAll(all);
          this.refresh();
        }
      });
    },

    // ---- 状态显示 ----
    statusIndex(v) {
      return Math.max(0, STATUS.findIndex(s => s.value === v));
    },
    statusLabel(v) {
      return (STATUS.find(s => s.value === v) ?? STATUS[0]).label;
    },
    statusClass(v) {
      if (v === "halfLeave") return "status-halfLeave";
      if (v === "leave") return "status-leave";
      return "";
    }
  }
};
</script>

<style lang="scss" scoped>
.page {
  padding: 24rpx;
  background: #f4f7fa;
  min-height: 100vh;
  box-sizing: border-box;
}

.app-header {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding-bottom: 16rpx;
  margin-bottom: 20rpx;
  position: relative;
  // 渐变分割线
  &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4rpx;
    border-radius: 4rpx;
    background: linear-gradient(90deg, #7c98e2 0%, #9ad0f5 45%, #e5eaf2 85%, rgba(229, 234, 242, 0) 100%);
  }
}
.app-name-cn {
  font-size: 30rpx;
  font-weight: 700;
  color: #223;
}
.app-icon {
  width: 40rpx;
  height: 40rpx;
  border-radius: 8rpx;
  margin-right: 2rpx;
}
.app-name-sep {
  color: #c5cdd8;
}
.app-name-en {
  font-size: 24rpx;
  letter-spacing: 1rpx;
  color: #7c8aa0;
}

.ctrl-bar {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 20rpx;
}
.week-label {
  font-size: 28rpx;
  font-weight: 700;
  color: #223;
}
.spacer { flex: 1; }

.week-nav {
  width: 56rpx;
  min-width: 56rpx;
  height: 56rpx;
  line-height: 52rpx;
  padding: 0;
  margin: 0;
  font-size: 30rpx;
  text-align: center;
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 8rpx;
  &.disabled { color: #ccc; }
}
.week-nav::after,
.mini-btn::after {
  border: none;
}

// 设置：三项横排，样式与底部统计卡片保持一致
.settings {
  display: flex;
  gap: 10rpx;
  margin-bottom: 20rpx;
}
.setting-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  padding: 14rpx 8rpx;
  background: #fff;
  border: 1px solid #e7ecf3;
  border-radius: 12rpx;
  box-sizing: border-box;
}
.setting-label {
  font-size: 24rpx;
  color: #667085;
  font-weight: 600;
  white-space: nowrap;
}

.time-btn {
  width: 150rpx;
  height: 56rpx;
  line-height: 56rpx;
  text-align: center;
  font-size: 24rpx;
  border: 1px solid #d1d5db;
  border-radius: 10rpx;
  background: #fff;
  box-sizing: border-box;
  &:active { background: #f3f4f6; }
  /* 下班未填：建议值（绿）/默认值（蓝）/空 */
  &.is-suggest {
    border-color: #7cc9a0;
    background: #f0fbf5;
    color: #229955;
    font-weight: 600;
  }
  &.is-default {
    border-color: #8fb4e8;
    background: #f2f7fe;
    color: #3377bb;
    font-weight: 600;
  }
  &.is-empty { color: #b3bbc6; }
}

.target-input {
  // 与 time-btn 同尺寸，保证和默认上班列对齐
  width: 150rpx;
  height: 56rpx;
  line-height: 56rpx;
  text-align: center;
  font-size: 24rpx;
  border: 1px solid #d1d5db;
  border-radius: 10rpx;
  background: #fff;
  box-sizing: border-box;
}

.mini-btn {
  padding: 0 20rpx;
  height: 56rpx;
  line-height: 54rpx;
  margin: 0;
  font-size: 24rpx;
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 8rpx;
  color: #333;
}

.day-list {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

// 周切换滑入动画：key 变化触发重建，按方向从对应侧滑入
.week-anim {
  &.anim-prev { animation: slide-in-left 0.25s ease-out; }
  &.anim-next { animation: slide-in-right 0.25s ease-out; }
}
@keyframes slide-in-left {
  from { transform: translateX(-80rpx); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}
@keyframes slide-in-right {
  from { transform: translateX(80rpx); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}

.day-card {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 14rpx;
  padding: 14rpx 18rpx;
  &.today {
    background: #eef7ff;
    border-color: #b9d7f7;
  }
  &.weekend {
    background: #fbfcfd;
    border-color: #f3f5f8;
    box-shadow: none;
    padding: 14rpx 18rpx;
    color: #b0b6c0;
    // 日期/星期与工作日同尺寸，仅置灰
    .day-date { color: #c0c6d0; font-weight: 700; font-size: 26rpx; }
    .day-week { color: #c8cdd6; font-size: 24rpx; }
    .day-top {
      border-bottom: none;
      margin-bottom: 0;
      padding-bottom: 0;
    }
  }
}

.day-top {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
  margin-bottom: 14rpx;
  padding-bottom: 10rpx;
  border-bottom: 1px solid #f0f2f6;
}

.day-date {
  font-size: 26rpx;
  font-weight: 700;
  color: #223;
}
.day-week {
  font-size: 24rpx;
  color: #7c8aa0;
}

// 列头：吸附在列表顶部，内边距与卡片内容对齐
.day-head {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #edf2fc;
  border-radius: 12rpx;
  padding: 10rpx 20rpx;
  margin-bottom: 12rpx;
}

// 行2：五列（上班 · 下班 · 状态 · 工时 · 操作）
.day-cols {
  display: flex;
  align-items: center;
}

.col {
  display: flex;
  align-items: center;
}
.col-label {
  font-size: 22rpx;
  color: #667085;
  font-weight: 600;
  text-align: center;
}
// 列宽分配：时间列宽一些，状态/工时/操作依次收窄
.col-time { width: 196rpx; justify-content: center; }
.col-status { flex: 1; justify-content: center; }
.col-hours { width: 96rpx; justify-content: center; }
.col-hours-expanded { width: 180rpx; }
.col-op { width: 84rpx; justify-content: center; }
.col-op-hidden { display: none; }

.status-chip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  height: 44rpx;
  padding: 0 14rpx;
  white-space: nowrap;
  // uni 的 text 组件默认 white-space: pre-line，会覆盖继承的 nowrap，需显式关闭
  text {
    white-space: nowrap;
  }
  font-size: 22rpx;
  background: #f4f7fa;
  border: 1px solid #e5e7eb;
  border-radius: 999rpx;
  color: #333;
  .caret {
    font-size: 18rpx;
    color: #9aa4b2;
  }
  &.status-halfLeave {
    color: #cc7722;
    background: #fff8ee;
    border-color: #f0dcc0;
  }
  &.status-leave {
    color: #777;
    background: #f5f5f5;
    border-color: #e5e5e5;
  }
}

.hours-val {
  font-size: 26rpx;
  font-weight: 700;
  color: #223;
  line-height: 44rpx;
}
.duration-number {
  font-weight: 700;
}
.duration-unit {
  color: #7c8aa0;
  font-weight: 400;
}
.duration-value {
  display: flex;
  align-items: baseline;
  justify-content: center;
}

.row-reset {
  color: #888;
  font-size: 22rpx;
  line-height: 44rpx;
  padding-left: 4rpx;
  &:active { color: #c00; }
}

.stat-grid {
  display: flex;
  gap: 10rpx;
  margin-top: 20rpx;
}
.stat-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  padding: 14rpx 8rpx;
  background: #fff;
  border: 1px solid #e7ecf3;
  border-radius: 12rpx;
}
.stat-label {
  font-size: 22rpx;
  color: #667085;
  font-weight: 600;
}
.stat-value {
  font-size: 30rpx;
  font-weight: 700;
  color: #223;
}

.footer {
  margin-top: 24rpx;
  text-align: center;
  font-size: 22rpx;
  color: #b3bbc6;
}
</style>
