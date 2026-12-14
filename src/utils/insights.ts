import type {
  PricingConfig,
  SessionSummary,
  TokenMode,
  UsageEvent,
} from '../types';
import {
  calculateEventCost,
  getEventTokens,
  isRequestEvent,
} from './aggregate';
import { toLocalDateKey } from './format';

export type HeatmapIntensity = 0 | 1 | 2 | 3 | 4;

export interface CalendarHeatmapCell {
  dateKey: string; // YYYY-MM-DD
  dayOfWeek: number; // 0 = Mon .. 6 = Sun
  weekIndex: number; // 0 .. weeksCount - 1
  inRange: boolean; // 是否落在最近 16 周窗口内（未超今日）
  tokens: number;
  requests: number;
  cost: number;
  level: HeatmapIntensity;
}

export interface CalendarMonthLabel {
  weekIndex: number;
  label: string;
}

export interface HourlyHeatmapCell {
  dayOfWeek: number; // 0 = Mon .. 6 = Sun
  hour: number; // 0 .. 23
  tokens: number;
  requests: number;
  cost: number;
  level: HeatmapIntensity;
}

export interface ActivityHeatmapData {
  /** 日历按周列组织：weeks[weekIndex][dayOfWeek(0=Mon..6=Sun)] */
  weeks: CalendarHeatmapCell[][];
  monthLabels: CalendarMonthLabel[];
  /** 星期×小时矩阵：hourlyMatrix[dayOfWeek(0=Mon..6=Sun)][hour(0..23)] */
  hourlyMatrix: HourlyHeatmapCell[][];
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  busiestDay: {
    dateKey: string;
    tokens: number;
    requests: number;
    cost: number;
  } | null;
  peakSlot: {
    dayOfWeek: number;
    dayLabel: string;
    hour: number;
    label: string;
    tokens: number;
    requests: number;
    cost: number;
  } | null;
  totalCalendarDays: number;
}

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** 将 JS getDay() (0=Sun..6=Sat) 转换为周一优先索引 (0=Mon..6=Sun) */
function toMondayFirstDay(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function addLocalDays(date: Date, deltaDays: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + deltaDays,
    0,
    0,
    0,
    0
  );
}

/**
 * 基于非零值分位数计算 0..4 热度色阶，避免单个极值把其他活跃格压成同色
 */
function computeQuantileLevel(
  value: number,
  sortedPositiveValues: number[]
): HeatmapIntensity {
  if (value <= 0 || sortedPositiveValues.length === 0) {
    return 0;
  }
  const n = sortedPositiveValues.length;
  if (n === 1) {
    return 4;
  }
  const q1 = sortedPositiveValues[Math.floor((n - 1) * 0.25)];
  const q2 = sortedPositiveValues[Math.floor((n - 1) * 0.5)];
  const q3 = sortedPositiveValues[Math.floor((n - 1) * 0.75)];

  if (value <= q1) return 1;
  if (value <= q2) return 2;
  if (value <= q3) return 3;
  return 4;
}

export function filterEventsByProject(
  events: UsageEvent[],
  sessions: Record<string, SessionSummary>,
  project: string
): UsageEvent[] {
  if (!project || project === 'ALL') {
    return events;
  }
  return events.filter((evt) => {
    const projectName =
      sessions[evt.sessionId]?.projectName ?? 'Outside of Project';
    return projectName === project;
  });
}

/**
 * 构建双视图活跃度热力图数据：
 * - Calendar（近 16 周按日网格）：基于当前所选项目的历史事件，避免被顶部 Today 筛选截断
 * - Peak Hours（7×24 星期×小时矩阵）：基于当前筛选范围事件
 */
export function buildActivityHeatmap(
  allProjectEvents: UsageEvent[],
  filteredEvents: UsageEvent[],
  pricing: PricingConfig,
  tokenMode: TokenMode,
  now: Date = new Date(),
  weeksCount = 16
): ActivityHeatmapData {
  const safeWeeks = Math.max(4, Math.floor(weeksCount));
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );
  const todayKey = toLocalDateKey(todayStart);

  // 对齐到本周一，再往前推 safeWeeks - 1 周，形成整洁的周一~周日矩形列
  const todayDow = toMondayFirstDay(todayStart);
  const currentWeekMonday = addLocalDays(todayStart, -todayDow);
  const gridStartDate = addLocalDays(currentWeekMonday, -(safeWeeks - 1) * 7);

  // 1. 聚合按日统计（覆盖全量项目历史用于计算 Streak，以及近 16 周网格渲染）
  const dailyMap = new Map<
    string,
    { tokens: number; requests: number; cost: number }
  >();

  for (const evt of allProjectEvents) {
    const ts = Date.parse(evt.createdAt);
    if (!Number.isFinite(ts)) continue;
    const d = new Date(ts);
    const key = toLocalDateKey(d);
    let bucket = dailyMap.get(key);
    if (!bucket) {
      bucket = { tokens: 0, requests: 0, cost: 0 };
      dailyMap.set(key, bucket);
    }
    if (isRequestEvent(evt)) {
      bucket.requests += 1;
    }
    bucket.tokens += getEventTokens(evt, tokenMode);
    bucket.cost += calculateEventCost(evt, pricing).cost;
  }

  // 构建近 16 周网格（周一..周日）
  const weeks: CalendarHeatmapCell[][] = [];
  const monthLabels: CalendarMonthLabel[] = [];
  const positiveDailyMetrics: number[] = [];
  let activeDays = 0;
  let totalCalendarDays = 0;
  let busiestDay: ActivityHeatmapData['busiestDay'] = null;
  let lastLabeledMonth = -1;

  for (let w = 0; w < safeWeeks; w++) {
    const col: CalendarHeatmapCell[] = [];
    for (let dow = 0; dow < 7; dow++) {
      const cellDate = addLocalDays(gridStartDate, w * 7 + dow);
      const dateKey = toLocalDateKey(cellDate);
      const inRange = cellDate.getTime() <= todayStart.getTime();
      const stats = inRange ? dailyMap.get(dateKey) : undefined;
      const tokens = stats?.tokens ?? 0;
      const requests = stats?.requests ?? 0;
      const cost = stats?.cost ?? 0;

      if (inRange) {
        totalCalendarDays += 1;
        if (tokens > 0 || requests > 0) {
          activeDays += 1;
          positiveDailyMetrics.push(tokens > 0 ? tokens : requests);
          if (
            !busiestDay ||
            tokens > busiestDay.tokens ||
            (tokens === busiestDay.tokens && requests > busiestDay.requests)
          ) {
            busiestDay = { dateKey, tokens, requests, cost };
          }
        }
      }

      if (dow === 0 && inRange) {
        const m = cellDate.getMonth();
        if (m !== lastLabeledMonth) {
          monthLabels.push({ weekIndex: w, label: MONTH_SHORT_LABELS[m] });
          lastLabeledMonth = m;
        }
      }

      col.push({
        dateKey,
        dayOfWeek: dow,
        weekIndex: w,
        inRange,
        tokens,
        requests,
        cost,
        level: 0,
      });
    }
    weeks.push(col);
  }

  positiveDailyMetrics.sort((a, b) => a - b);
  for (const col of weeks) {
    for (const cell of col) {
      if (!cell.inRange) continue;
      const metric = cell.tokens > 0 ? cell.tokens : cell.requests;
      cell.level = computeQuantileLevel(metric, positiveDailyMetrics);
    }
  }

  // 计算 Current Streak（若今天未活跃但昨天活跃，仍计入当前连续天数）与 Longest Streak
  const allActiveDateKeys = Array.from(dailyMap.entries())
    .filter(([, v]) => v.tokens > 0 || v.requests > 0)
    .map(([k]) => k)
    .sort();
  const activeKeySet = new Set(allActiveDateKeys);

  let currentStreak = 0;
  let cursorDate = activeKeySet.has(todayKey)
    ? todayStart
    : addLocalDays(todayStart, -1);
  while (activeKeySet.has(toLocalDateKey(cursorDate))) {
    currentStreak += 1;
    cursorDate = addLocalDays(cursorDate, -1);
  }

  let longestStreak = 0;
  let run = 0;
  let prevDayMs: number | null = null;
  for (const key of allActiveDateKeys) {
    const [y, m, d] = key.split('-').map(Number);
    const dayMs = Date.UTC(y, m - 1, d);
    if (prevDayMs !== null && dayMs - prevDayMs === 86_400_000) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) {
      longestStreak = run;
    }
    prevDayMs = dayMs;
  }

  // 2. 构建 7×24 星期×小时热力矩阵（基于当前筛选事件）
  const hourlyMatrix: HourlyHeatmapCell[][] = Array.from({ length: 7 }, (_, dow) =>
    Array.from({ length: 24 }, (_, hour) => ({
      dayOfWeek: dow,
      hour,
      tokens: 0,
      requests: 0,
      cost: 0,
      level: 0 as HeatmapIntensity,
    }))
  );

  for (const evt of filteredEvents) {
    const ts = Date.parse(evt.createdAt);
    if (!Number.isFinite(ts)) continue;
    const d = new Date(ts);
    const dow = toMondayFirstDay(d);
    const hour = d.getHours();
    const cell = hourlyMatrix[dow][hour];
    if (isRequestEvent(evt)) {
      cell.requests += 1;
    }
    cell.tokens += getEventTokens(evt, tokenMode);
    cell.cost += calculateEventCost(evt, pricing).cost;
  }

  const positiveHourlyMetrics: number[] = [];
  let peakSlot: ActivityHeatmapData['peakSlot'] = null;

  for (let dow = 0; dow < 7; dow++) {
    for (let hour = 0; hour < 24; hour++) {
      const cell = hourlyMatrix[dow][hour];
      const metric = cell.tokens > 0 ? cell.tokens : cell.requests;
      if (metric > 0) {
        positiveHourlyMetrics.push(metric);
        if (
          !peakSlot ||
          cell.tokens > peakSlot.tokens ||
          (cell.tokens === peakSlot.tokens && cell.requests > peakSlot.requests)
        ) {
          const hh = String(hour).padStart(2, '0');
          const dayLabel = WEEKDAY_LABELS[dow];
          peakSlot = {
            dayOfWeek: dow,
            dayLabel,
            hour,
            label: `${dayLabel} ${hh}:00`,
            tokens: cell.tokens,
            requests: cell.requests,
            cost: cell.cost,
          };
        }
      }
    }
  }

  positiveHourlyMetrics.sort((a, b) => a - b);
  for (let dow = 0; dow < 7; dow++) {
    for (let hour = 0; hour < 24; hour++) {
      const cell = hourlyMatrix[dow][hour];
      const metric = cell.tokens > 0 ? cell.tokens : cell.requests;
      cell.level = computeQuantileLevel(metric, positiveHourlyMetrics);
    }
  }

  return {
    weeks,
    monthLabels,
    hourlyMatrix,
    activeDays,
    currentStreak,
    longestStreak,
    busiestDay,
    peakSlot,
    totalCalendarDays,
  };
}

export interface ToolAnalyticsItem {
  name: string;
  /** 工具被调用总次数（含同一步多次调用） */
  callCount: number;
  /** 占所有工具调用次数的比例（0..1） */
  share: number;
  /** 包含该工具的请求步数（同一步多次调用去重记 1 步） */
  stepCount: number;
  /** 含该工具的请求步数平均上下文大小（inputTokens + cacheReadTokens） */
  avgContextTokens: number;
  /** 按同一步工具调用次数占比分摊后的关联 Token（遵循 tokenMode） */
  attributedTokens: number;
  /** 按同一步工具调用次数占比分摊后的估算费用 */
  attributedCost: number;
}

export interface ToolAnalyticsData {
  items: ToolAnalyticsItem[];
  totalToolCalls: number;
  uniqueTools: number;
  stepsWithTools: number;
  totalRequestSteps: number;
  toolStepRate: number;
}

/**
 * 统计工具调用排行与关联上下文/费用分摊。
 * 同一请求步若调用多个工具，按该步内各工具出现次数比例分摊 Token 与费用，避免重复计账。
 */
export function buildToolAnalytics(
  events: UsageEvent[],
  pricing: PricingConfig,
  tokenMode: TokenMode
): ToolAnalyticsData {
  const map = new Map<
    string,
    {
      callCount: number;
      stepCount: number;
      contextTokensSum: number;
      attributedTokens: number;
      attributedCost: number;
    }
  >();

  let totalToolCalls = 0;
  let stepsWithTools = 0;
  let totalRequestSteps = 0;

  for (const evt of events) {
    if (isRequestEvent(evt)) {
      totalRequestSteps += 1;
    }

    const names = Array.isArray(evt.toolNames)
      ? evt.toolNames.filter((n) => typeof n === 'string' && n.trim().length > 0)
      : [];

    if (names.length === 0) {
      continue;
    }

    stepsWithTools += 1;
    totalToolCalls += names.length;

    const contextSize =
      Math.max(0, Number(evt.inputTokens) || 0) +
      Math.max(0, Number(evt.cacheReadTokens) || 0);
    const stepTokens = getEventTokens(evt, tokenMode);
    const stepCost = calculateEventCost(evt, pricing).cost;

    const perStepCounts = new Map<string, number>();
    for (const rawName of names) {
      const name = rawName.trim();
      perStepCounts.set(name, (perStepCounts.get(name) ?? 0) + 1);
    }

    for (const [name, countInStep] of perStepCounts.entries()) {
      const weight = countInStep / names.length;
      let acc = map.get(name);
      if (!acc) {
        acc = {
          callCount: 0,
          stepCount: 0,
          contextTokensSum: 0,
          attributedTokens: 0,
          attributedCost: 0,
        };
        map.set(name, acc);
      }
      acc.callCount += countInStep;
      acc.stepCount += 1;
      acc.contextTokensSum += contextSize;
      acc.attributedTokens += stepTokens * weight;
      acc.attributedCost += stepCost * weight;
    }
  }

  const items: ToolAnalyticsItem[] = Array.from(map.entries())
    .map(([name, acc]) => ({
      name,
      callCount: acc.callCount,
      share: totalToolCalls > 0 ? acc.callCount / totalToolCalls : 0,
      stepCount: acc.stepCount,
      avgContextTokens:
        acc.stepCount > 0 ? acc.contextTokensSum / acc.stepCount : 0,
      attributedTokens: acc.attributedTokens,
      attributedCost: acc.attributedCost,
    }))
    .sort((a, b) => {
      if (b.callCount !== a.callCount) return b.callCount - a.callCount;
      return b.attributedTokens - a.attributedTokens;
    });

  return {
    items,
    totalToolCalls,
    uniqueTools: items.length,
    stepsWithTools,
    totalRequestSteps,
    toolStepRate: totalRequestSteps > 0 ? stepsWithTools / totalRequestSteps : 0,
  };
}
