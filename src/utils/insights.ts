import type {
  PricingConfig,
  SessionSummary,
  TokenMode,
  UsageEvent,
} from '../types';
import {
  calculateCacheHitRate,
  calculateEventCost,
  getEventTokens,
  isErrorEvent,
  isRequestEvent,
} from './aggregate';
import { formatModelName, toLocalDateKey } from './format';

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

export interface SessionTreeNode {
  sessionId: string;
  parentConversationId?: string;
  title: string;
  agentName: string;
  projectName: string;
  inheritedProject: boolean;
  primaryModel: string;
  primaryModelName: string;
  depth: number;
  descendantCount: number;

  // 节点自身指标
  ownRequests: number;
  ownErrorCount: number;
  ownInputTokens: number;
  ownOutputTokens: number;
  ownNonCachedTokens: number;
  ownCacheReadTokens: number;
  ownDisplayTokens: number;
  ownCacheHitRate: number;
  ownCost: number;
  ownLastActiveAt: string;

  // 整棵子树汇总指标（含自身与全部后代子代理）
  subtreeRequests: number;
  subtreeErrorCount: number;
  subtreeInputTokens: number;
  subtreeOutputTokens: number;
  subtreeNonCachedTokens: number;
  subtreeCacheReadTokens: number;
  subtreeDisplayTokens: number;
  subtreeCacheHitRate: number;
  subtreeCost: number;
  subtreeLastActiveAt: string;

  children: SessionTreeNode[];
}

export interface FlattenedTreeRow {
  node: SessionTreeNode;
  hasChildren: boolean;
  isExpanded: boolean;
}

interface OwnSessionAcc {
  requests: number;
  errorCount: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cost: number;
  lastActiveAt: string;
  lastActiveMs: number;
  modelTokens: Map<string, number>;
}

/**
 * 构建父子代理归因树：
 * - 即使父会话在当前时间段无自身事件，只要其后代子代理有事件且父会话存在于 sessions 中，仍将其拉入树中作为容器节点，保持完整层级。
 * - 递归汇总整棵子树的总请求、Token、缓存命中率、估算费用与后代数量。
 */
export function buildSessionTree(
  filteredEvents: UsageEvent[],
  sessions: Record<string, SessionSummary>,
  pricing: PricingConfig,
  tokenMode: TokenMode
): SessionTreeNode[] {
  const ownMap = new Map<string, OwnSessionAcc>();

  for (const evt of filteredEvents) {
    let acc = ownMap.get(evt.sessionId);
    if (!acc) {
      acc = {
        requests: 0,
        errorCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cost: 0,
        lastActiveAt: '',
        lastActiveMs: -Infinity,
        modelTokens: new Map<string, number>(),
      };
      ownMap.set(evt.sessionId, acc);
    }

    const input = Math.max(0, Number(evt.inputTokens) || 0);
    const output = Math.max(0, Number(evt.outputTokens) || 0);
    const cacheRead = Math.max(0, Number(evt.cacheReadTokens) || 0);
    const displayTokens = getEventTokens(evt, tokenMode);
    const { cost } = calculateEventCost(evt, pricing);

    if (isRequestEvent(evt)) {
      acc.requests += 1;
    }
    if (isErrorEvent(evt)) {
      acc.errorCount += 1;
    }
    acc.inputTokens += input;
    acc.outputTokens += output;
    acc.cacheReadTokens += cacheRead;
    acc.cost += cost;

    if (evt.model) {
      acc.modelTokens.set(
        evt.model,
        (acc.modelTokens.get(evt.model) ?? 0) + Math.max(1, displayTokens)
      );
    }

    const ts = Date.parse(evt.createdAt);
    if (Number.isFinite(ts) && ts >= acc.lastActiveMs) {
      acc.lastActiveMs = ts;
      acc.lastActiveAt = evt.createdAt;
    }
  }

  // 向上补齐祖先会话节点（保证即使父节点在当前筛选窗口内没有新事件，层级也不中断）
  const includedIds = new Set<string>(ownMap.keys());
  for (const sessionId of Array.from(includedIds)) {
    const visited = new Set<string>([sessionId]);
    let parentId = sessions[sessionId]?.parentConversationId ?? '';
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      if (sessions[parentId]) {
        includedIds.add(parentId);
        parentId = sessions[parentId].parentConversationId ?? '';
      } else {
        break;
      }
    }
  }

  // 建立节点对象
  const nodeMap = new Map<string, SessionTreeNode>();
  const subtreeModelTokens = new Map<string, Map<string, number>>();

  for (const sessionId of includedIds) {
    const meta = sessions[sessionId];
    const acc = ownMap.get(sessionId);

    const ownInput = acc?.inputTokens ?? 0;
    const ownOutput = acc?.outputTokens ?? 0;
    const ownCacheRead = acc?.cacheReadTokens ?? 0;
    const ownNonCached = ownInput + ownOutput;
    const ownDisplay =
      tokenMode === 'total' ? ownNonCached + ownCacheRead : ownNonCached;

    const modelCounts = new Map<string, number>();
    if (acc) {
      for (const [m, v] of acc.modelTokens.entries()) {
        modelCounts.set(m, v);
      }
    }
    subtreeModelTokens.set(sessionId, modelCounts);

    const primaryModel = pickPrimaryModel(modelCounts);

    nodeMap.set(sessionId, {
      sessionId,
      parentConversationId: meta?.parentConversationId,
      title: meta?.title || `Session ${sessionId.slice(0, 8)}`,
      agentName: meta?.agentName ?? '',
      projectName: meta?.projectName ?? 'Outside of Project',
      inheritedProject: Boolean(meta?.inheritedProject),
      primaryModel,
      primaryModelName: primaryModel ? formatModelName(primaryModel) : '—',
      depth: 0,
      descendantCount: 0,

      ownRequests: acc?.requests ?? 0,
      ownErrorCount: acc?.errorCount ?? 0,
      ownInputTokens: ownInput,
      ownOutputTokens: ownOutput,
      ownNonCachedTokens: ownNonCached,
      ownCacheReadTokens: ownCacheRead,
      ownDisplayTokens: ownDisplay,
      ownCacheHitRate: calculateCacheHitRate(ownInput, ownCacheRead),
      ownCost: acc?.cost ?? 0,
      ownLastActiveAt: acc?.lastActiveAt || meta?.lastActiveAt || '',

      subtreeRequests: acc?.requests ?? 0,
      subtreeErrorCount: acc?.errorCount ?? 0,
      subtreeInputTokens: ownInput,
      subtreeOutputTokens: ownOutput,
      subtreeNonCachedTokens: ownNonCached,
      subtreeCacheReadTokens: ownCacheRead,
      subtreeDisplayTokens: ownDisplay,
      subtreeCacheHitRate: calculateCacheHitRate(ownInput, ownCacheRead),
      subtreeCost: acc?.cost ?? 0,
      subtreeLastActiveAt: acc?.lastActiveAt || meta?.lastActiveAt || '',

      children: [],
    });
  }

  // 挂载父子边（跳过无效或会形成环的边）
  const roots: SessionTreeNode[] = [];
  for (const node of nodeMap.values()) {
    const pid = node.parentConversationId;
    if (pid && pid !== node.sessionId && nodeMap.has(pid) && !createsCycle(nodeMap, node.sessionId, pid)) {
      nodeMap.get(pid)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  // 递归汇总子树指标并排序
  const rollup = (node: SessionTreeNode, depth: number): void => {
    node.depth = depth;
    const modelBag = subtreeModelTokens.get(node.sessionId)!;

    let descendantCount = 0;
    let requests = node.ownRequests;
    let errorCount = node.ownErrorCount;
    let inputTokens = node.ownInputTokens;
    let outputTokens = node.ownOutputTokens;
    let cacheReadTokens = node.ownCacheReadTokens;
    let cost = node.ownCost;
    let latestIso = node.ownLastActiveAt;
    let latestMs = latestIso ? Date.parse(latestIso) : -Infinity;

    for (const child of node.children) {
      rollup(child, depth + 1);
      descendantCount += 1 + child.descendantCount;
      requests += child.subtreeRequests;
      errorCount += child.subtreeErrorCount;
      inputTokens += child.subtreeInputTokens;
      outputTokens += child.subtreeOutputTokens;
      cacheReadTokens += child.subtreeCacheReadTokens;
      cost += child.subtreeCost;

      const childMs = child.subtreeLastActiveAt
        ? Date.parse(child.subtreeLastActiveAt)
        : -Infinity;
      if (Number.isFinite(childMs) && childMs > latestMs) {
        latestMs = childMs;
        latestIso = child.subtreeLastActiveAt;
      }

      const childBag = subtreeModelTokens.get(child.sessionId);
      if (childBag) {
        for (const [m, v] of childBag.entries()) {
          modelBag.set(m, (modelBag.get(m) ?? 0) + v);
        }
      }
    }

    node.children.sort(compareTreeNodes);

    const nonCached = inputTokens + outputTokens;
    const displayTokens =
      tokenMode === 'total' ? nonCached + cacheReadTokens : nonCached;
    const primaryModel = pickPrimaryModel(modelBag);

    node.descendantCount = descendantCount;
    node.subtreeRequests = requests;
    node.subtreeErrorCount = errorCount;
    node.subtreeInputTokens = inputTokens;
    node.subtreeOutputTokens = outputTokens;
    node.subtreeNonCachedTokens = nonCached;
    node.subtreeCacheReadTokens = cacheReadTokens;
    node.subtreeDisplayTokens = displayTokens;
    node.subtreeCacheHitRate = calculateCacheHitRate(inputTokens, cacheReadTokens);
    node.subtreeCost = cost;
    node.subtreeLastActiveAt = latestIso;
    if (primaryModel) {
      node.primaryModel = primaryModel;
      node.primaryModelName = formatModelName(primaryModel);
    }
  };

  for (const root of roots) {
    rollup(root, 0);
  }
  roots.sort(compareTreeNodes);

  return roots;
}

function compareTreeNodes(a: SessionTreeNode, b: SessionTreeNode): number {
  if (b.subtreeDisplayTokens !== a.subtreeDisplayTokens) {
    return b.subtreeDisplayTokens - a.subtreeDisplayTokens;
  }
  if (b.subtreeRequests !== a.subtreeRequests) {
    return b.subtreeRequests - a.subtreeRequests;
  }
  return b.subtreeLastActiveAt.localeCompare(a.subtreeLastActiveAt);
}

function pickPrimaryModel(modelTokens: Map<string, number>): string {
  let best = '';
  let bestVal = -1;
  for (const [model, val] of modelTokens.entries()) {
    if (val > bestVal) {
      bestVal = val;
      best = model;
    }
  }
  return best;
}

function createsCycle(
  nodeMap: Map<string, SessionTreeNode>,
  childId: string,
  candidateParentId: string
): boolean {
  const visited = new Set<string>([childId]);
  let cur: string | undefined = candidateParentId;
  while (cur) {
    if (visited.has(cur)) return true;
    visited.add(cur);
    cur = nodeMap.get(cur)?.parentConversationId;
  }
  return false;
}

/**
 * 按当前展开状态把会话树拍平为表格可直接渲染的有序行列表
 */
export function flattenVisibleSessionTree(
  roots: SessionTreeNode[],
  expandedIds: Set<string>
): FlattenedTreeRow[] {
  const rows: FlattenedTreeRow[] = [];
  const visit = (node: SessionTreeNode) => {
    const hasChildren = node.children.length > 0;
    const isExpanded = hasChildren && expandedIds.has(node.sessionId);
    rows.push({ node, hasChildren, isExpanded });
    if (isExpanded) {
      for (const child of node.children) {
        visit(child);
      }
    }
  };
  for (const root of roots) {
    visit(root);
  }
  return rows;
}

/**
 * 收集所有包含子节点的会话 ID（用于“展开全部”按钮）
 */
export function collectExpandableSessionIds(roots: SessionTreeNode[]): string[] {
  const ids: string[] = [];
  const visit = (node: SessionTreeNode) => {
    if (node.children.length > 0) {
      ids.push(node.sessionId);
      for (const child of node.children) {
        visit(child);
      }
    }
  };
  for (const root of roots) {
    visit(root);
  }
  return ids;
}

export interface SessionDrilldownStep {
  id: string;
  stepIndex: number;
  stepLabel: string;
  createdAt: string;
  model: string;
  modelName: string;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  contextTokens: number; // inputTokens + cacheReadTokens
  displayTokens: number;
  cacheHitRate: number;
  cost: number;
  cacheSaved: number;
  toolNames: string[];
  isError: boolean;
  error?: string;
  modelChanged: boolean;
  cacheMissSpike: boolean;
}

export interface RelatedSessionLink {
  sessionId: string;
  title: string;
  agentName: string;
}

export interface SessionDrilldownData {
  sessionId: string;
  title: string;
  projectName: string;
  inheritedProject: boolean;
  agentName: string;
  firstActiveAt: string;
  lastActiveAt: string;
  durationMs: number;
  totalRequests: number;
  errorCount: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  displayTokens: number;
  peakContextTokens: number;
  cacheHitRate: number;
  totalCost: number;
  cacheSaved: number;
  modelSwitches: number;
  cacheMissSpikes: number;
  modelsUsed: string[];
  steps: SessionDrilldownStep[];
  toolAnalytics: ToolAnalyticsData;
  parentSession: RelatedSessionLink | null;
  childSessions: RelatedSessionLink[];
}

/**
 * 构建单会话下钻诊断数据：
 * - 按 stepIndex 升序还原逐轮上下文膨胀曲线（input + cacheRead + output）
 * - 自动标注模型切换节点（modelChanged）与缓存骤降异常点（cacheMissSpike）
 * - 汇总本会话 Top 工具分布与直接父/子会话快捷跳转关系
 */
export function buildSessionDrilldown(
  sessionId: string,
  allEvents: UsageEvent[],
  sessions: Record<string, SessionSummary>,
  pricing: PricingConfig,
  tokenMode: TokenMode
): SessionDrilldownData | null {
  const meta = sessions[sessionId];
  const sessionEvents = allEvents
    .filter((evt) => evt.sessionId === sessionId)
    .sort((a, b) => {
      if (a.stepIndex !== b.stepIndex) return a.stepIndex - b.stepIndex;
      return a.createdAt.localeCompare(b.createdAt);
    });

  if (!meta && sessionEvents.length === 0) {
    return null;
  }

  let totalRequests = 0;
  let errorCount = 0;
  let totalInput = 0;
  let totalOutput = 0;
  let totalCacheRead = 0;
  let peakContextTokens = 0;
  let totalCost = 0;
  let totalCacheSaved = 0;
  let modelSwitches = 0;
  let cacheMissSpikes = 0;
  const modelsUsedSet = new Set<string>();

  let prevModel = '';
  let prevContext = 0;
  let prevHitRate = 0;

  const steps: SessionDrilldownStep[] = [];

  for (const evt of sessionEvents) {
    const input = Math.max(0, Number(evt.inputTokens) || 0);
    const output = Math.max(0, Number(evt.outputTokens) || 0);
    const cacheRead = Math.max(0, Number(evt.cacheReadTokens) || 0);
    const contextTokens = input + cacheRead;
    const displayTokens = getEventTokens(evt, tokenMode);
    const hitRate = calculateCacheHitRate(input, cacheRead);
    const { cost, cacheSaved } = calculateEventCost(evt, pricing);
    const errFlag = isErrorEvent(evt);
    const model = (evt.model ?? '').trim();

    if (isRequestEvent(evt)) {
      totalRequests += 1;
    }
    if (errFlag) {
      errorCount += 1;
    }
    totalInput += input;
    totalOutput += output;
    totalCacheRead += cacheRead;
    totalCost += cost;
    totalCacheSaved += cacheSaved;
    if (contextTokens > peakContextTokens) {
      peakContextTokens = contextTokens;
    }
    if (model) {
      modelsUsedSet.add(model);
    }

    const modelChanged = Boolean(model && prevModel && model !== prevModel);
    if (modelChanged) {
      modelSwitches += 1;
    }

    // 缓存骤降检测：上一步已建立一定上下文 (>=4K) 且缓存命中率较高 (>=35%)，
    // 本步命中率骤降超过 40 个百分点且未命中新增输入 >= 4K 时标记为 Cache Miss Spike
    const cacheMissSpike =
      prevContext >= 4000 &&
      prevHitRate >= 0.35 &&
      input >= 4000 &&
      prevHitRate - hitRate >= 0.4;
    if (cacheMissSpike) {
      cacheMissSpikes += 1;
    }

    const toolNames = Array.isArray(evt.toolNames)
      ? evt.toolNames.filter((n) => typeof n === 'string' && n.trim().length > 0)
      : [];

    steps.push({
      id: evt.id,
      stepIndex: evt.stepIndex,
      stepLabel: `#${evt.stepIndex}`,
      createdAt: evt.createdAt,
      model,
      modelName: model ? formatModelName(model) : '—',
      inputTokens: input,
      cacheReadTokens: cacheRead,
      outputTokens: output,
      contextTokens,
      displayTokens,
      cacheHitRate: hitRate,
      cost,
      cacheSaved,
      toolNames,
      isError: errFlag,
      ...(evt.error ? { error: evt.error } : {}),
      modelChanged,
      cacheMissSpike,
    });

    if (model) {
      prevModel = model;
    }
    if (contextTokens > 0) {
      prevContext = contextTokens;
      prevHitRate = hitRate;
    }
  }

  const firstActiveAt =
    sessionEvents[0]?.createdAt || meta?.firstActiveAt || '';
  const lastActiveAt =
    sessionEvents[sessionEvents.length - 1]?.createdAt || meta?.lastActiveAt || '';
  const startMs = firstActiveAt ? Date.parse(firstActiveAt) : NaN;
  const endMs = lastActiveAt ? Date.parse(lastActiveAt) : NaN;
  const durationMs =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
      ? endMs - startMs
      : 0;

  const parentId = meta?.parentConversationId;
  const parentMeta = parentId ? sessions[parentId] : undefined;
  const parentSession: RelatedSessionLink | null = parentMeta
    ? {
        sessionId: parentMeta.sessionId,
        title: parentMeta.title,
        agentName: parentMeta.agentName ?? '',
      }
    : null;

  const childSessions: RelatedSessionLink[] = Object.values(sessions)
    .filter((s) => s.parentConversationId === sessionId)
    .sort((a, b) => a.firstActiveAt.localeCompare(b.firstActiveAt))
    .map((s) => ({
      sessionId: s.sessionId,
      title: s.title,
      agentName: s.agentName ?? '',
    }));

  const nonCached = totalInput + totalOutput;
  const displayTokens =
    tokenMode === 'total' ? nonCached + totalCacheRead : nonCached;

  return {
    sessionId,
    title: meta?.title || `Session ${sessionId.slice(0, 8)}`,
    projectName: meta?.projectName || 'Outside of Project',
    inheritedProject: Boolean(meta?.inheritedProject),
    agentName: meta?.agentName ?? '',
    firstActiveAt,
    lastActiveAt,
    durationMs,
    totalRequests,
    errorCount,
    inputTokens: totalInput,
    outputTokens: totalOutput,
    cacheReadTokens: totalCacheRead,
    displayTokens,
    peakContextTokens,
    cacheHitRate: calculateCacheHitRate(totalInput, totalCacheRead),
    totalCost,
    cacheSaved: totalCacheSaved,
    modelSwitches,
    cacheMissSpikes,
    modelsUsed: Array.from(modelsUsedSet),
    steps,
    toolAnalytics: buildToolAnalytics(sessionEvents, pricing, tokenMode),
    parentSession,
    childSessions,
  };
}
