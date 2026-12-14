import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  GitBranch,
  Repeat2,
  Wrench,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../i18n';
import type { CurrencyCode, TokenMode } from '../types';
import {
  formatCompactNumber,
  formatCurrency,
  formatNumber,
  formatPercent,
  formatTimeOnly,
} from '../utils/format';
import type {
  SessionDrilldownData,
  SessionDrilldownStep,
} from '../utils/insights';

interface SessionDrilldownDrawerProps {
  data: SessionDrilldownData | null;
  currency: CurrencyCode;
  tokenMode: TokenMode;
  onClose: () => void;
  onSelectSession: (sessionId: string) => void;
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '< 1s';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min < 60) return sec > 0 ? `${min}m ${sec}s` : `${min}m`;
  const hrs = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

interface StepTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SessionDrilldownStep }>;
  currency: CurrencyCode;
}

function StepChartTooltip({ active, payload, currency }: StepTooltipProps) {
  const { t } = useI18n();
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const step = payload[0].payload;
  return (
    <div className="min-w-[210px] rounded-xl border border-gray-100 bg-white p-3 text-xs shadow-[0_12px_32px_rgba(15,23,42,0.14)]">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1.5">
        <span className="font-semibold text-gray-900">
          {t('drilldown.colStep')} {step.stepLabel} · {formatTimeOnly(step.createdAt)}
        </span>
        <span className="font-medium text-gray-700">
          {formatCurrency(step.cost, currency)}
        </span>
      </div>
      <div className="mt-1.5 text-[11px] font-medium text-gray-600">
        {step.modelName}
      </div>
      <div className="mt-2 space-y-1 tabular-nums text-[11px]">
        <div className="flex justify-between gap-4">
          <span className="flex items-center gap-1.5 text-gray-500">
            <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
            {t('drilldown.legendCache')}
          </span>
          <span className="font-medium text-gray-800">
            {formatNumber(step.cacheReadTokens)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="flex items-center gap-1.5 text-gray-500">
            <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
            {t('drilldown.legendInput')}
          </span>
          <span className="font-medium text-gray-800">
            {formatNumber(step.inputTokens)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="flex items-center gap-1.5 text-gray-500">
            <span className="h-2 w-2 rounded-full bg-[#6366F1]" />
            {t('drilldown.legendOutput')}
          </span>
          <span className="font-medium text-gray-800">
            {formatNumber(step.outputTokens)}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-t border-gray-100 pt-1 text-gray-600">
          <span>{t('drilldown.contextSize')}</span>
          <span className="font-semibold text-gray-900">
            {formatNumber(step.contextTokens)} (
            {t('drilldown.hitSuffix', { rate: formatPercent(step.cacheHitRate) })})
          </span>
        </div>
      </div>

      {(step.modelChanged || step.cacheMissSpike || step.isError) && (
        <div className="mt-2 flex flex-wrap gap-1 border-t border-gray-100 pt-1.5">
          {step.modelChanged && (
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-600">
              {t('drilldown.badgeSwitch')}
            </span>
          )}
          {step.cacheMissSpike && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
              {t('drilldown.badgeCacheMiss')}
            </span>
          )}
          {step.isError && (
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-600">
              {t('drilldown.badgeError')}
            </span>
          )}
        </div>
      )}

      {step.toolNames.length > 0 && (
        <div className="mt-2 border-t border-gray-100 pt-1.5 text-[11px] text-gray-500">
          {t('drilldown.tooltipTools', {
            list:
              step.toolNames.slice(0, 4).join(', ') +
              (step.toolNames.length > 4 ? ` +${step.toolNames.length - 4}` : ''),
          })}
        </div>
      )}
    </div>
  );
}

export function SessionDrilldownDrawer({
  data,
  currency,
  tokenMode,
  onClose,
  onSelectSession,
}: SessionDrilldownDrawerProps) {
  const { t } = useI18n();
  useEffect(() => {
    if (!data) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [data, onClose]);

  if (!data) {
    return null;
  }

  const topTools = data.toolAnalytics.items.slice(0, 6);
  const maxToolCalls = Math.max(1, ...topTools.map((t) => t.callCount));
  const modelSwitchSteps = data.steps.filter((s) => s.modelChanged);
  const cacheMissSteps = data.steps.filter((s) => s.cacheMissSpike);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/25 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-drilldown-title"
        className="flex h-full w-full max-w-3xl flex-col bg-[#F7F8FA] shadow-[-16px_0_48px_rgba(15,23,42,0.16)]"
      >
        {/* 头部 */}
        <div className="shrink-0 border-b border-gray-200/80 bg-white px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="session-drilldown-title"
                  className="truncate text-base font-semibold text-gray-900"
                >
                  {data.title}
                </h2>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700">
                  {data.projectName}
                </span>
                {data.agentName && (
                  <span className="rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-gray-600">
                    {data.agentName}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
                <span className="font-mono">{data.sessionId}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  <span>
                    {t('drilldown.duration', {
                      duration: formatDuration(data.durationMs),
                    })}
                  </span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close session diagnostics"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 父/子会话快速跳转条 */}
          {(data.parentSession || data.childSessions.length > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-3 text-xs">
              <GitBranch className="h-3.5 w-3.5 text-indigo-500" />
              {data.parentSession && (
                <button
                  type="button"
                  onClick={() => onSelectSession(data.parentSession!.sessionId)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-gray-700 transition-colors hover:border-blue-300 hover:text-blue-700"
                >
                  <span>
                    {t('drilldown.parentLink', { title: data.parentSession.title })}
                  </span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
              {data.childSessions.map((child) => (
                <button
                  key={child.sessionId}
                  type="button"
                  onClick={() => onSelectSession(child.sessionId)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 transition-colors hover:bg-indigo-100"
                >
                  <span>{child.agentName || child.title}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 可滚动诊断内容区 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {/* 4 张紧凑 KPI 摘要卡 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-gray-200/70 bg-white p-3.5">
              <div className="text-[11px] font-medium text-gray-400">
                {t('drilldown.requests')}
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-gray-900">
                {formatNumber(data.totalRequests)}
              </div>
              <div className="mt-1 text-[11px] text-gray-400">
                {data.errorCount > 0 ? (
                  <span className="text-rose-600">
                    {t('drilldown.errors', { count: data.errorCount })}
                  </span>
                ) : (
                  t('kpi.zeroErrors')
                )}
              </div>
            </div>

            <div className="rounded-xl border border-gray-200/70 bg-white p-3.5">
              <div className="text-[11px] font-medium text-gray-400">
                {t('drilldown.tokensLabel', {
                  mode:
                    tokenMode === 'total'
                      ? t('tokenMode.includeCache')
                      : t('tokenMode.nonCached'),
                })}
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-gray-900">
                {formatCompactNumber(data.displayTokens)}
              </div>
              <div className="mt-1 text-[11px] text-gray-400">
                {t('drilldown.peakCtx', {
                  value: formatCompactNumber(data.peakContextTokens),
                })}
              </div>
            </div>

            <div className="rounded-xl border border-gray-200/70 bg-white p-3.5">
              <div className="text-[11px] font-medium text-gray-400">
                {t('drilldown.cacheHitRate')}
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-gray-900">
                {formatPercent(data.cacheHitRate)}
              </div>
              <div className="mt-1 text-[11px]">
                {data.cacheMissSpikes > 0 ? (
                  <span className="text-amber-600">
                    {t('drilldown.cacheMissSpikes', {
                      count: data.cacheMissSpikes,
                    })}
                  </span>
                ) : (
                  <span className="text-emerald-600">
                    {t('drilldown.cacheStable')}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-gray-200/70 bg-white p-3.5">
              <div className="text-[11px] font-medium text-gray-400">
                {t('drilldown.estCost', { currency })}
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-gray-900">
                {formatCurrency(data.totalCost, currency)}
              </div>
              <div className="mt-1 text-[11px] text-emerald-600">
                {t('drilldown.saved', {
                  amount: formatCurrency(data.cacheSaved, currency),
                })}
              </div>
            </div>
          </div>

          {/* 逐轮上下文膨胀与缓存曲线 */}
          <div className="rounded-2xl border border-gray-200/70 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">
                  {t('drilldown.timelineTitle')}
                </h3>
                <p className="mt-0.5 text-xs text-gray-400">
                  {t('drilldown.timelineDesc')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#7DD3FC]" />
                  {t('drilldown.legendCache')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#2563EB]" />
                  {t('drilldown.legendInput')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#6366F1]" />
                  {t('drilldown.legendOutput')}
                </span>
                {data.modelSwitches > 0 && (
                  <span className="inline-flex items-center gap-1 text-indigo-600">
                    <Repeat2 className="h-3 w-3" />
                    {t('drilldown.switchCount', { count: data.modelSwitches })}
                  </span>
                )}
                {data.cacheMissSpikes > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <AlertTriangle className="h-3 w-3" />
                    {t('drilldown.missCount', { count: data.cacheMissSpikes })}
                  </span>
                )}
              </div>
            </div>

            {data.steps.length === 0 ? (
              <div className="mt-4 rounded-xl bg-[#F7F8FA] py-10 text-center text-xs text-gray-400">
                {t('drilldown.noEvents')}
              </div>
            ) : (
              <div className="mt-4 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.steps}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="drillCacheGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.05} />
                      </linearGradient>
                      <linearGradient id="drillInputGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0.08} />
                      </linearGradient>
                      <linearGradient id="drillOutputGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366F1" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#6366F1" stopOpacity={0.1} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      stroke="#F1F5F9"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="stepLabel"
                      tick={{ fontSize: 11, fill: '#94A3B8' }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCompactNumber(Number(v))}
                      tick={{ fontSize: 11, fill: '#94A3B8' }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      content={<StepChartTooltip currency={currency} />}
                    />
                    {modelSwitchSteps.map((s) => (
                      <ReferenceLine
                        key={`sw-${s.id}`}
                        x={s.stepLabel}
                        stroke="#6366F1"
                        strokeDasharray="3 3"
                        strokeWidth={1.5}
                      />
                    ))}
                    {cacheMissSteps.map((s) => (
                      <ReferenceLine
                        key={`cm-${s.id}`}
                        x={s.stepLabel}
                        stroke="#F59E0B"
                        strokeDasharray="3 3"
                        strokeWidth={1.5}
                      />
                    ))}
                    <Area
                      type="monotone"
                      dataKey="cacheReadTokens"
                      stackId="ctx"
                      stroke="#38BDF8"
                      strokeWidth={1.5}
                      fill="url(#drillCacheGrad)"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="inputTokens"
                      stackId="ctx"
                      stroke="#2563EB"
                      strokeWidth={1.75}
                      fill="url(#drillInputGrad)"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="outputTokens"
                      stackId="ctx"
                      stroke="#6366F1"
                      strokeWidth={1.5}
                      fill="url(#drillOutputGrad)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* 本会话 Top 工具分布 */}
          {topTools.length > 0 && (
            <div className="rounded-2xl border border-gray-200/70 bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                  <Wrench className="h-3.5 w-3.5 text-blue-600" />
                  <span>{t('drilldown.topTools')}</span>
                </h3>
                <span className="text-xs text-gray-400">
                  {t('drilldown.toolsSummary', {
                    calls: data.toolAnalytics.totalToolCalls,
                    tools: data.toolAnalytics.uniqueTools,
                  })}
                </span>
              </div>
              <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {topTools.map((tool) => (
                  <div
                    key={tool.name}
                    className="rounded-xl bg-[#F7F8FA] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="truncate font-mono text-[11px] font-medium text-gray-800">
                        {tool.name}
                      </code>
                      <span className="shrink-0 tabular-nums text-[11px] font-semibold text-gray-900">
                        {tool.callCount}×
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-200/80">
                      <div
                        className="h-full rounded-full bg-[#3B82F6]"
                        style={{
                          width: `${Math.max(4, (tool.callCount / maxToolCalls) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 逐轮步骤明细表 */}
          {data.steps.length > 0 && (
            <div className="rounded-2xl border border-gray-200/70 bg-white">
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
                <h3 className="text-sm font-semibold text-gray-900">
                  {t('drilldown.stepTableTitle')}
                </h3>
                <span className="text-xs text-gray-400">
                  {t('drilldown.stepsCount', { count: data.steps.length })}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-100 text-[11px] font-medium text-gray-400">
                      <th className="py-2.5 pl-5 pr-2">{t('drilldown.colStep')}</th>
                      <th className="px-2 py-2.5">{t('drilldown.colTime')}</th>
                      <th className="px-2 py-2.5">{t('drilldown.colModelSignals')}</th>
                      <th className="px-2 py-2.5 text-right">{t('drilldown.colNewIn')}</th>
                      <th className="px-2 py-2.5 text-right">{t('drilldown.colCache')}</th>
                      <th className="px-2 py-2.5 text-right">{t('drilldown.colOut')}</th>
                      <th className="py-2.5 pl-2 pr-5">{t('drilldown.colTools')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100/80 text-gray-700">
                    {data.steps.map((step) => (
                      <tr
                        key={step.id}
                        className={
                          step.isError
                            ? 'bg-rose-50/40'
                            : step.cacheMissSpike
                              ? 'bg-amber-50/40'
                              : 'hover:bg-[#F9FAFB]'
                        }
                      >
                        <td className="py-2.5 pl-5 pr-2 font-mono text-[11px] text-gray-500">
                          {step.stepLabel}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-2 py-2.5 text-[11px] text-gray-400">
                          {formatTimeOnly(step.createdAt)}
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[11px] font-medium text-gray-800">
                              {step.modelName}
                            </span>
                            {step.modelChanged && (
                              <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600">
                                {t('drilldown.badgeSwitchShort')}
                              </span>
                            )}
                            {step.cacheMissSpike && (
                              <span className="rounded-full bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                {t('drilldown.badgeCacheMissShort')}
                              </span>
                            )}
                            {step.isError && (
                              <span
                                className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700"
                                title={step.error}
                              >
                                {t('drilldown.badgeErrorShort')}
                              </span>
                            )}
                          </div>
                          {step.error && (
                            <div className="mt-0.5 max-w-[240px] truncate text-[10px] text-rose-600">
                              {step.error}
                            </div>
                          )}
                        </td>
                        <td className="tabular-nums px-2 py-2.5 text-right text-gray-900">
                          {formatCompactNumber(step.inputTokens)}
                        </td>
                        <td className="tabular-nums px-2 py-2.5 text-right text-sky-600">
                          {formatCompactNumber(step.cacheReadTokens)}
                        </td>
                        <td className="tabular-nums px-2 py-2.5 text-right text-indigo-600">
                          {formatCompactNumber(step.outputTokens)}
                        </td>
                        <td className="max-w-[160px] py-2.5 pl-2 pr-5">
                          {step.toolNames.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {step.toolNames.slice(0, 2).map((t, i) => (
                                <code
                                  key={`${step.id}-t-${i}`}
                                  className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-600"
                                >
                                  {t}
                                </code>
                              ))}
                              {step.toolNames.length > 2 && (
                                <span className="text-[10px] text-gray-400">
                                  +{step.toolNames.length - 2}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
