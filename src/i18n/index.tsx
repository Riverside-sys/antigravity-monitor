import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Locale = 'zh' | 'en';

const STORAGE_KEY = 'antigravity-monitor-locale';

const en = {
  // Tabs & Navigation
  'tab.overview': 'Overview',
  'tab.insights': 'Insights',

  // TopBar filters & actions
  'filter.time': 'Time',
  'filter.project': 'Project',
  'filter.allProjects': 'All Projects',
  'filter.outsideProject': 'Outside of Project',
  'time.today': 'Today',
  'time.7d': 'Last 7 days',
  'time.30d': 'Last 30 days',
  'time.all': 'All time',
  'time.custom': 'Custom',
  'tokenMode.nonCached': 'Non-cached',
  'tokenMode.includeCache': 'Include Cache',
  'tokenMode.withCache': 'With Cache',
  'tokenMode.tooltip':
    'Switch token counting mode: Non-cached (Input + Output) or Include Cache (+ Cache Read)',
  'kpiView.all': 'All KPIs',
  'kpiView.cost': 'Cost',
  'kpiView.cache': 'Cache',
  'action.autoRefresh': '30s Auto',
  'action.paused': 'Paused',
  'action.autoRefreshOnTitle': 'Auto-refresh every 30s (Last updated {time})',
  'action.autoRefreshOffTitle': 'Auto-refresh paused, click to resume',
  'action.refreshNowTitle': 'Refresh now (Last updated {time})',
  'action.dataDir': 'Data Dir',
  'action.dataDirTitle': 'Current data directory: {path} (click to change)',
  'action.dataDirDefaultTitle': 'Configure local Antigravity data directory',
  'action.pricing': 'Pricing',
  'action.export': 'Export',
  'action.exportCsv': 'Export CSV',
  'action.exportCsvDesc': 'UTF-8 BOM spreadsheet, opens cleanly in Excel',
  'action.exportJson': 'Export JSON',
  'action.exportJsonDesc': 'Full filter metadata, session summaries & raw events',
  'action.exportScope': 'Scope: {mode} · {time}',
  'action.switchLangTitle': 'Switch language (中文 / English)',
  'action.switchToDark': 'Switch to dark mode',
  'action.switchToLight': 'Switch to light mode',

  // KPI Cards
  'kpi.estimatedCost': 'Estimated Cost',
  'kpi.cacheSaved': 'Cache saved {amount}',
  'kpi.cacheActivity': 'Cache & Activity',
  'kpi.hitRate': 'hit rate',
  'kpi.sessionsAndProjects': '{sessions} active sessions · {projects} projects',
  'kpi.modelRequests': 'Model Requests',
  'kpi.requestsUnit': 'requests',
  'kpi.failedCount': '{count} failed',
  'kpi.zeroErrors': '0 errors',
  'kpi.tokens': 'Tokens',
  'kpi.inShort': 'In',
  'kpi.outShort': 'Out',
  'kpi.cacheShort': 'Cache',

  // Main Trend Chart
  'trend.costTitle': 'Cost ({currency})',
  'trend.tokensTitle': 'Tokens ({mode})',
  'trend.requestsTitle': 'Model Requests',
  'trend.metricCost': 'Cost',
  'trend.metricTokens': 'Tokens',
  'trend.metricRequests': 'Requests',
  'trend.byModel': 'By Model',
  'trend.byProject': 'By Project',
  'trend.noActivity': 'No activity',

  // Model Breakdown
  'model.estCost': 'Est. {amount}',
  'model.failed': '{count} failed',
  'model.requests': 'Requests',
  'model.tokens': 'Tokens',
  'model.requestsUnit': 'requests',
  'model.tokensUnit': 'tokens',

  // Activity Heatmap
  'heatmap.title': 'Activity Heatmap',
  'heatmap.activeDays': 'Active {days} days',
  'heatmap.streak': 'Streak {days}d',
  'heatmap.bestStreak': '(Best {days}d)',
  'heatmap.peak': 'Peak {slot}',
  'heatmap.calendarView': 'Calendar (16w)',
  'heatmap.hourlyView': 'Peak Hours (7×24)',
  'heatmap.clickToFilter': '· Click to filter this day',
  'heatmap.calendarHint':
    'Hover cells to inspect daily usage; click an active day to filter it',
  'heatmap.hourlyHint':
    'Activity intensity by weekday & hour for current filters (local time)',
  'heatmap.less': 'Less',
  'heatmap.more': 'More',

  // Tool Analytics
  'tools.title': 'Tool Call Analytics',
  'tools.callsAndTools': '{calls} calls · {tools} tools',
  'tools.toolSteps': 'Tool steps {rate}',
  'tools.sortByCalls': 'By Calls',
  'tools.sortByAvgCtx': 'By Avg Context',
  'tools.empty': 'No tool call records in the current filter range',
  'tools.callsUnit': 'calls',
  'tools.avgCtx': 'Avg Ctx',
  'tools.avgCtxTooltip': 'Average context size (Input + Cache Read) for steps using this tool',
  'tools.estTooltip': 'Estimated cost attributed proportionally by calls per step',
  'tools.collapse': 'Show less',
  'tools.expandAll': 'Show all {count} tools',

  // Sessions & Subagents Table
  'sessions.title': 'Sessions & Subagents',
  'sessions.sortedByTree':
    'Sorted by {mode} · {roots} root sessions ({total} active)',
  'sessions.sortedByFlat': 'Sorted by {mode} · {total} sessions',
  'sessions.expandSubagents': 'Expand Subagents',
  'sessions.collapseAll': 'Collapse All',
  'sessions.treeView': 'Tree',
  'sessions.flatView': 'Flat',
  'sessions.collapseTop': 'Show Top {limit}',
  'sessions.viewAll': 'View all {count}',
  'sessions.colSession': 'Session',
  'sessions.colProject': 'Project',
  'sessions.colModel': 'Primary Model',
  'sessions.colRequests': 'Requests',
  'sessions.colNonCached': 'Non-cached',
  'sessions.colCacheRead': 'Cache Read',
  'sessions.colHitRate': 'Hit Rate',
  'sessions.colEstCost': 'Est. Cost',
  'sessions.colLastActive': 'Last Active',
  'sessions.subagentsBadge': '+{count} subagents',
  'sessions.subtreeHint':
    'Subtree total ({own} own req + {descendants} subagents)',
  'sessions.inheritedProjectHint': '{project} (inherited from root session)',
  'sessions.errBadge': '{count} err',

  // Session Drilldown Drawer
  'drilldown.duration': 'Duration {duration}',
  'drilldown.parentLink': '↑ Parent: {title}',
  'drilldown.requests': 'Requests',
  'drilldown.errors': '{count} errors',
  'drilldown.tokensLabel': 'Tokens ({mode})',
  'drilldown.peakCtx': 'Peak Ctx {value}',
  'drilldown.cacheHitRate': 'Cache Hit Rate',
  'drilldown.cacheMissSpikes': '{count} cache miss spike(s)',
  'drilldown.cacheStable': 'Cache healthy',
  'drilldown.estCost': 'Est. Cost ({currency})',
  'drilldown.saved': 'Saved {amount}',
  'drilldown.timelineTitle': 'Context Growth & Cache Timeline',
  'drilldown.timelineDesc':
    'Step-by-step context window growth (Cache Read + New Input + Output)',
  'drilldown.legendCache': 'Cache Read',
  'drilldown.legendInput': 'New Input',
  'drilldown.legendOutput': 'Output',
  'drilldown.switchCount': '{count} switch',
  'drilldown.missCount': '{count} miss spike',
  'drilldown.noEvents':
    'No model events in this session (may be a parent container node)',
  'drilldown.topTools': 'Session Top Tools',
  'drilldown.toolsSummary': '{calls} calls · {tools} unique',
  'drilldown.stepTableTitle': 'Step-by-Step Timeline',
  'drilldown.stepsCount': '{count} steps',
  'drilldown.colStep': 'Step',
  'drilldown.colTime': 'Time',
  'drilldown.colModelSignals': 'Model & Signals',
  'drilldown.colNewIn': 'New In',
  'drilldown.colCache': 'Cache',
  'drilldown.colOut': 'Out',
  'drilldown.colTools': 'Tools',
  'drilldown.contextSize': 'Context Size',
  'drilldown.hitSuffix': '{rate} hit',
  'drilldown.badgeSwitch': 'Model Switch',
  'drilldown.badgeCacheMiss': 'Cache Miss Spike',
  'drilldown.badgeError': 'Error',
  'drilldown.badgeSwitchShort': 'switch',
  'drilldown.badgeCacheMissShort': 'cache miss',
  'drilldown.badgeErrorShort': 'error',
  'drilldown.tooltipTools': 'Tools: {list}',

  // Pricing Modal
  'pricing.title': 'Pricing & Currency Settings',
  'pricing.subtitle':
    'Configure display currency, exchange rate, and model rates (USD / 1M Tokens). Saved locally.',
  'pricing.currencyLabel': 'Display Currency',
  'pricing.rateLabel': 'USD → CNY Exchange Rate',
  'pricing.tableTitle': 'Model Rates (USD / 1M Tokens)',
  'pricing.resetDefaults': 'Reset Defaults',
  'pricing.colModel': 'Model',
  'pricing.colInput': 'Input ($/1M)',
  'pricing.colCacheRead': 'Cache Read ($/1M)',
  'pricing.colOutput': 'Output ($/1M)',
  'pricing.addPlaceholder': 'Add model ID (e.g. gemini-4-pro-high)',
  'pricing.addModel': 'Add Model',
  'pricing.errModelExists': 'Model "{id}" already exists in the list',
  'pricing.errInvalidRate': 'USD → CNY rate must be a number greater than 0',
  'pricing.errInvalidPrice': 'Prices for model {id} must be >= 0',
  'pricing.errSaveFailed': 'Failed to save pricing settings',
  'pricing.cancel': 'Cancel',
  'pricing.saving': 'Saving...',
  'pricing.save': 'Save Settings',

  // Data Dir Modal
  'dataDir.title': 'Antigravity Data Directory',
  'dataDir.subtitle':
    '100% local read-only. Defaults to ~/.gemini/antigravity automatically.',
  'dataDir.activeDir': 'Active Directory',
  'dataDir.sourceConfig': 'Custom (UI)',
  'dataDir.sourceEnv': 'ENV (ANTIGRAVITY_DATA_DIR)',
  'dataDir.sourceDefault': 'Default (~/.gemini/antigravity)',
  'dataDir.brainDetected': 'brain/ session logs directory detected',
  'dataDir.brainMissing': 'Directory exists, but brain/ subfolder was not found',
  'dataDir.dirMissing':
    'Directory does not exist. Specify your Antigravity data folder below.',
  'dataDir.inputLabel':
    'Custom Antigravity Data Directory (leave empty for env/default)',
  'dataDir.inputHint':
    'Supports Windows / macOS / Linux paths and ~ shorthand, or set ANTIGRAVITY_DATA_DIR env var. Saved locally in data/config.json.',
  'dataDir.resetDefault': 'Reset Default',
  'dataDir.cancel': 'Cancel',
  'dataDir.saving': 'Saving...',
  'dataDir.saveRescan': 'Save & Rescan',
  'dataDir.errSaveFailed': 'Failed to save data directory config',

  // App states, errors, footer, toasts
  'app.loadErrorTitle': 'Unable to read local Antigravity usage data',
  'app.loadErrorDefault': 'Failed to load local monitoring data',
  'app.loadErrorHttp': 'Failed to load usage data (HTTP {status})',
  'app.retry': 'Retry',
  'app.refreshBanner':
    'Refresh error: {error} (showing last cached snapshot)',
  'app.emptyNoLogsTitle': 'No Antigravity session logs found in current folder',
  'app.emptyNoLogsDesc':
    'Scanned: {path}. If your Antigravity data lives elsewhere, click below to choose it.',
  'app.emptyRangeTitle': 'No usage records in the selected range',
  'app.emptyRangeDesc':
    'Try expanding the time range (e.g. All time) or switching to All Projects.',
  'app.emptyInsightsTitle': 'No sessions in the selected range',
  'app.emptyInsightsDesc':
    'Click any colored day in the heatmap above or expand the time range.',
  'app.chooseDataDir': 'Choose Antigravity Data Directory',
  'app.viewAllRecords': 'View All Records',
  'app.footerScanned':
    'Scanned {scanned} sessions · {legacy} legacy (.pb) sessions not counted',
  'app.footerNoSqlite':
    ' · Built-in SQLite unavailable on this Node version (upgrade to Node 22.5+ for project names & titles)',
  'app.footerDbUnavailable':
    ' · conversation_summaries.db unavailable (showing fallback metadata)',
  'toast.pricingSaved': 'Pricing & currency settings saved',
  'toast.dataDirUpdated': 'Data directory updated and rescanned',
  'toast.dataDirReset': 'Restored default data directory',
  'toast.exported': 'Exported {filename}',
  'toast.dateFiltered': 'Filtered single day: {date}',
  'toast.saveFailedHttp': 'Save failed (HTTP {status})',
} as const;

export type MessageKey = keyof typeof en;

const zh: Record<MessageKey, string> = {
  // Tabs & Navigation
  'tab.overview': '总览',
  'tab.insights': '深度洞察',

  // TopBar filters & actions
  'filter.time': '时间',
  'filter.project': '项目',
  'filter.allProjects': '全部项目',
  'filter.outsideProject': 'Outside of Project',
  'time.today': '今日',
  'time.7d': '近 7 天',
  'time.30d': '近 30 天',
  'time.all': '全部时间',
  'time.custom': '自定义',
  'tokenMode.nonCached': '非缓存',
  'tokenMode.includeCache': '含缓存',
  'tokenMode.withCache': '含缓存总 Token',
  'tokenMode.tooltip':
    '切换 Token 统计口径：默认仅非缓存 (Input + Output)，或含缓存读取 (+ Cache Read)',
  'kpiView.all': '全部卡片',
  'kpiView.cost': '仅费用',
  'kpiView.cache': '仅缓存',
  'action.autoRefresh': '30秒自动',
  'action.paused': '已暂停',
  'action.autoRefreshOnTitle': '已开启每 30 秒静默刷新（上次更新 {time}）',
  'action.autoRefreshOffTitle': '自动刷新已暂停，点击开启',
  'action.refreshNowTitle': '立即刷新（上次更新 {time}）',
  'action.dataDir': '数据目录',
  'action.dataDirTitle': '当前数据目录：{path}（点击更改）',
  'action.dataDirDefaultTitle': '配置 Antigravity 本地数据目录',
  'action.pricing': '单价设置',
  'action.export': '导出',
  'action.exportCsv': '导出 CSV',
  'action.exportCsvDesc': 'UTF-8 BOM 明细表，Excel 直接打开不乱码',
  'action.exportJson': '导出 JSON',
  'action.exportJsonDesc': '完整筛选元数据、会话汇总与事件明细',
  'action.exportScope': '口径：{mode} · {time}',
  'action.switchLangTitle': '切换界面语言（中文 / English）',
  'action.switchToDark': '切换暗黑模式',
  'action.switchToLight': '切换浅色模式',

  // KPI Cards
  'kpi.estimatedCost': '估算等效费用',
  'kpi.cacheSaved': '缓存已节省 {amount}',
  'kpi.cacheActivity': '缓存与活跃度',
  'kpi.hitRate': '命中率',
  'kpi.sessionsAndProjects': '{sessions} 个活跃会话 · {projects} 个项目',
  'kpi.modelRequests': '模型请求次数',
  'kpi.requestsUnit': '次请求',
  'kpi.failedCount': '{count} 次失败',
  'kpi.zeroErrors': '0 次报错',
  'kpi.tokens': 'Token 消耗',
  'kpi.inShort': '输入',
  'kpi.outShort': '输出',
  'kpi.cacheShort': '缓存',

  // Main Trend Chart
  'trend.costTitle': '估算费用 ({currency})',
  'trend.tokensTitle': 'Token 趋势 ({mode})',
  'trend.requestsTitle': '模型请求趋势',
  'trend.metricCost': '费用',
  'trend.metricTokens': 'Tokens',
  'trend.metricRequests': '请求数',
  'trend.byModel': '按模型',
  'trend.byProject': '按项目',
  'trend.noActivity': '当日无活动',

  // Model Breakdown
  'model.estCost': '估算 {amount}',
  'model.failed': '{count} 次失败',
  'model.requests': '请求次数',
  'model.tokens': 'Token 消耗',
  'model.requestsUnit': '次请求',
  'model.tokensUnit': 'tokens',

  // Activity Heatmap
  'heatmap.title': '活跃度热力图',
  'heatmap.activeDays': '活跃 {days} 天',
  'heatmap.streak': '连续 {days} 天',
  'heatmap.bestStreak': '(最长 {days} 天)',
  'heatmap.peak': '峰值 {slot}',
  'heatmap.calendarView': '日历 (近16周)',
  'heatmap.hourlyView': '时段分布 (7×24)',
  'heatmap.clickToFilter': '· 点击筛选该日',
  'heatmap.calendarHint': '悬停方格查看当日用量，点击有数据的日期可快捷筛选该日',
  'heatmap.hourlyHint': '按当前时间与项目筛选统计一周内各时段活跃强度（本地时间）',
  'heatmap.less': '少',
  'heatmap.more': '多',

  // Tool Analytics
  'tools.title': '工具调用分析',
  'tools.callsAndTools': '{calls} 次调用 · {tools} 种工具',
  'tools.toolSteps': '工具步占比 {rate}',
  'tools.sortByCalls': '按调用次数',
  'tools.sortByAvgCtx': '按平均上下文',
  'tools.empty': '当前筛选范围内暂无工具调用记录',
  'tools.callsUnit': '次',
  'tools.avgCtx': '均上下文',
  'tools.avgCtxTooltip': '包含该工具的请求步数平均上下文大小（Input + Cache Read）',
  'tools.estTooltip': '按同一步各工具调用次数占比分摊的估算费用',
  'tools.collapse': '收起列表',
  'tools.expandAll': '展开全部 {count} 个工具',

  // Sessions & Subagents Table
  'sessions.title': '会话与子代理归因',
  'sessions.sortedByTree': '按{mode}排序 · {roots} 个主会话（共 {total} 个活跃会话）',
  'sessions.sortedByFlat': '按{mode}排序 · 共 {total} 个会话',
  'sessions.expandSubagents': '展开子代理',
  'sessions.collapseAll': '全部收起',
  'sessions.treeView': '树状',
  'sessions.flatView': '平铺',
  'sessions.collapseTop': '收起至 Top {limit}',
  'sessions.viewAll': '查看全部 {count} 个',
  'sessions.colSession': '会话',
  'sessions.colProject': '项目',
  'sessions.colModel': '主力模型',
  'sessions.colRequests': '请求数',
  'sessions.colNonCached': '非缓存',
  'sessions.colCacheRead': '缓存读取',
  'sessions.colHitRate': '命中率',
  'sessions.colEstCost': '估算费用',
  'sessions.colLastActive': '最后活跃',
  'sessions.subagentsBadge': '含 {count} 个子代理',
  'sessions.subtreeHint': '整棵子树汇总（含自身 {own} 次请求 + {descendants} 个子代理）',
  'sessions.inheritedProjectHint': '{project}（继承自主会话项目）',
  'sessions.errBadge': '{count} 错',

  // Session Drilldown Drawer
  'drilldown.duration': '持续 {duration}',
  'drilldown.parentLink': '↑ 主会话：{title}',
  'drilldown.requests': '请求次数',
  'drilldown.errors': '{count} 次报错',
  'drilldown.tokensLabel': 'Token ({mode})',
  'drilldown.peakCtx': '峰值上下文 {value}',
  'drilldown.cacheHitRate': '缓存命中率',
  'drilldown.cacheMissSpikes': '{count} 次缓存骤降',
  'drilldown.cacheStable': '缓存稳定',
  'drilldown.estCost': '估算费用 ({currency})',
  'drilldown.saved': '已省 {amount}',
  'drilldown.timelineTitle': '逐轮上下文膨胀与缓存曲线',
  'drilldown.timelineDesc': '逐轮上下文窗口变化（Cache Read + New Input + Output）',
  'drilldown.legendCache': '缓存读取',
  'drilldown.legendInput': '新增输入',
  'drilldown.legendOutput': '模型输出',
  'drilldown.switchCount': '{count} 次切模型',
  'drilldown.missCount': '{count} 次缓存骤降',
  'drilldown.noEvents': '该会话暂无模型调用事件（可能仅作为父级容器节点存在）',
  'drilldown.topTools': '本会话高频工具',
  'drilldown.toolsSummary': '共 {calls} 次调用 · {tools} 种工具',
  'drilldown.stepTableTitle': '逐轮步骤明细',
  'drilldown.stepsCount': '共 {count} 步',
  'drilldown.colStep': '步骤',
  'drilldown.colTime': '时间',
  'drilldown.colModelSignals': '模型与信号',
  'drilldown.colNewIn': '新增输入',
  'drilldown.colCache': '缓存',
  'drilldown.colOut': '输出',
  'drilldown.colTools': '工具',
  'drilldown.contextSize': '上下文大小',
  'drilldown.hitSuffix': '命中 {rate}',
  'drilldown.badgeSwitch': '模型切换',
  'drilldown.badgeCacheMiss': '缓存骤降',
  'drilldown.badgeError': '报错',
  'drilldown.badgeSwitchShort': '切模型',
  'drilldown.badgeCacheMissShort': '缓存骤降',
  'drilldown.badgeErrorShort': '报错',
  'drilldown.tooltipTools': '调用工具：{list}',

  // Pricing Modal
  'pricing.title': '单价与币种配置',
  'pricing.subtitle':
    '配置展示币种、汇率与各模型单价（单位：USD / 1M Tokens），保存后立即持久化到本地',
  'pricing.currencyLabel': '展示币种',
  'pricing.rateLabel': 'USD → CNY 汇率',
  'pricing.tableTitle': '模型单价表（USD / 1M Tokens）',
  'pricing.resetDefaults': '恢复默认参考价',
  'pricing.colModel': '模型',
  'pricing.colInput': '输入 ($/1M)',
  'pricing.colCacheRead': '缓存读取 ($/1M)',
  'pricing.colOutput': '输出 ($/1M)',
  'pricing.addPlaceholder': '添加未列出的模型 ID（如 gemini-4-pro-high）',
  'pricing.addModel': '添加模型',
  'pricing.errModelExists': '模型 "{id}" 已在列表中',
  'pricing.errInvalidRate': 'USD → CNY 汇率必须是大于 0 的有效数字',
  'pricing.errInvalidPrice': '模型 {id} 的单价必须为大于或等于 0 的数字',
  'pricing.errSaveFailed': '保存单价配置失败',
  'pricing.cancel': '取消',
  'pricing.saving': '保存中...',
  'pricing.save': '保存配置',

  // Data Dir Modal
  'dataDir.title': 'Antigravity 数据目录',
  'dataDir.subtitle': '100% 本地只读，默认自动识别当前系统的 ~/.gemini/antigravity',
  'dataDir.activeDir': '当前生效目录',
  'dataDir.sourceConfig': '手动配置 (UI)',
  'dataDir.sourceEnv': '环境变量 (ANTIGRAVITY_DATA_DIR)',
  'dataDir.sourceDefault': '默认目录 (~/.gemini/antigravity)',
  'dataDir.brainDetected': '已检测到 brain 会话日志目录',
  'dataDir.brainMissing': '目录存在，但未找到 brain 子目录',
  'dataDir.dirMissing': '该目录不存在，请在下方指定正确的 Antigravity 数据目录',
  'dataDir.inputLabel': '自定义 Antigravity 数据目录（留空则使用环境变量或默认路径）',
  'dataDir.inputHint':
    '支持 Windows / macOS / Linux 绝对路径及 ~ 缩写；也可通过环境变量 ANTIGRAVITY_DATA_DIR 指定。配置仅保存在本地 data/config.json。',
  'dataDir.resetDefault': '恢复默认',
  'dataDir.cancel': '取消',
  'dataDir.saving': '保存中...',
  'dataDir.saveRescan': '保存并重新扫描',
  'dataDir.errSaveFailed': '保存数据目录配置失败',

  // App states, errors, footer, toasts
  'app.loadErrorTitle': '无法读取本地 Antigravity 用量数据',
  'app.loadErrorDefault': '加载本地监控数据失败',
  'app.loadErrorHttp': '加载用量数据失败 (HTTP {status})',
  'app.retry': '重试加载',
  'app.refreshBanner': '刷新数据时遇到问题：{error}（当前展示最近一次成功缓存）',
  'app.emptyNoLogsTitle': '未在当前数据目录检测到 Antigravity 会话日志',
  'app.emptyNoLogsDesc':
    '当前扫描目录：{path}。如果你的 Antigravity 数据存放在其他位置，可点击下方按钮手动指定。',
  'app.emptyRangeTitle': '当前筛选范围内暂无模型用量记录',
  'app.emptyRangeDesc': '可以尝试扩大时间范围（如全部时间）或切换为全部项目',
  'app.emptyInsightsTitle': '当前筛选范围内暂无会话记录',
  'app.emptyInsightsDesc': '可点击上方日历中有颜色的日期方格，或扩大时间范围查看历史会话',
  'app.chooseDataDir': '指定 Antigravity 数据目录',
  'app.viewAllRecords': '查看全部记录',
  'app.footerScanned': '已扫描 {scanned} 个新版会话；{legacy} 个早期旧格式 (.pb) 会话未计入',
  'app.footerNoSqlite':
    ' · 当前 Node 版本不支持内置 SQLite（升级至 Node 22.5+ 可关联项目名称与会话标题）',
  'app.footerDbUnavailable': ' · conversation_summaries.db 不可用，已按降级元数据展示',
  'toast.pricingSaved': '单价与汇率配置已保存',
  'toast.dataDirUpdated': '数据目录已更新并完成重新扫描',
  'toast.dataDirReset': '已恢复默认数据目录',
  'toast.exported': '已导出 {filename}',
  'toast.dateFiltered': '已筛选单日数据：{date}',
  'toast.saveFailedHttp': '保存失败 (HTTP {status})',
};

export const translations: Record<Locale, Record<MessageKey, string>> = {
  en,
  zh,
};

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  const template = translations[locale][key] ?? translations.en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, token: string) =>
    token in params ? String(params[token]) : `{${token}}`
  );
}

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'zh';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  const navLang = (window.navigator?.language ?? '').toLowerCase();
  return navLang.startsWith('zh') ? 'zh' : 'en';
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectInitialLocale());

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'zh' ? 'en' : 'zh';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    }
  }, [locale]);

  const t = useCallback(
    (key: MessageKey, params?: Record<string, string | number>) =>
      translate(locale, key, params),
    [locale]
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: 'zh',
      setLocale: () => {},
      toggleLocale: () => {},
      t: (key, params) => translate('zh', key, params),
    };
  }
  return ctx;
}
