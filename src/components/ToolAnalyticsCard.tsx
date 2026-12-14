import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Wrench } from 'lucide-react';
import { useI18n } from '../i18n';
import type { CurrencyCode, TokenMode } from '../types';
import {
  formatCompactNumber,
  formatCurrency,
  formatNumber,
  formatPercent,
} from '../utils/format';
import type { ToolAnalyticsData } from '../utils/insights';

type ToolSortMode = 'calls' | 'avg_context';

interface ToolAnalyticsCardProps {
  data: ToolAnalyticsData;
  currency: CurrencyCode;
  tokenMode: TokenMode;
}

const DEFAULT_VISIBLE_COUNT = 8;

export function ToolAnalyticsCard({
  data,
  currency,
  tokenMode,
}: ToolAnalyticsCardProps) {
  const { t } = useI18n();
  const [sortMode, setSortMode] = useState<ToolSortMode>('calls');
  const [expanded, setExpanded] = useState(false);

  const sortedItems = useMemo(() => {
    const copy = [...data.items];
    if (sortMode === 'avg_context') {
      copy.sort((a, b) => {
        if (b.avgContextTokens !== a.avgContextTokens) {
          return b.avgContextTokens - a.avgContextTokens;
        }
        return b.callCount - a.callCount;
      });
    } else {
      copy.sort((a, b) => {
        if (b.callCount !== a.callCount) return b.callCount - a.callCount;
        return b.attributedTokens - a.attributedTokens;
      });
    }
    return copy;
  }, [data.items, sortMode]);

  const maxBarValue = useMemo(() => {
    if (sortedItems.length === 0) return 1;
    return Math.max(
      1,
      ...sortedItems.map((it) =>
        sortMode === 'avg_context' ? it.avgContextTokens : it.callCount
      )
    );
  }, [sortedItems, sortMode]);

  const visibleItems = expanded
    ? sortedItems
    : sortedItems.slice(0, DEFAULT_VISIBLE_COUNT);
  const hasMore = sortedItems.length > DEFAULT_VISIBLE_COUNT;

  return (
    <section className="rounded-2xl border border-gray-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-slate-800 dark:bg-[#131926]">
      {/* 头部：标题 + 摘要徽标 + 排序切换胶囊 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
              {t('tools.title')}
            </h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-slate-800 dark:text-slate-400">
              {tokenMode === 'total'
                ? t('tokenMode.includeCache')
                : t('tokenMode.nonCached')}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8FA] px-2.5 py-1 dark:bg-[#1C2434]">
              <Wrench className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>
                {t('tools.callsAndTools', {
                  calls: formatNumber(data.totalToolCalls),
                  tools: data.uniqueTools,
                })}
              </span>
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8FA] px-2.5 py-1 dark:bg-[#1C2434]">
              <Layers className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
              <span>
                {t('tools.toolSteps', { rate: formatPercent(data.toolStepRate) })}{' '}
                <span className="text-gray-400 dark:text-slate-500">
                  ({data.stepsWithTools}/{data.totalRequestSteps})
                </span>
              </span>
            </span>
          </div>
        </div>

        {/* 排序胶囊 */}
        <div
          role="group"
          aria-label="Tool ranking sort mode"
          className="flex items-center rounded-full bg-[#ECEEF2] p-1 text-xs font-medium dark:bg-[#1C2434]"
        >
          <button
            type="button"
            onClick={() => setSortMode('calls')}
            className={`cursor-pointer rounded-full px-3 py-1 transition-all ${
              sortMode === 'calls'
                ? 'bg-white text-gray-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {t('tools.sortByCalls')}
          </button>
          <button
            type="button"
            onClick={() => setSortMode('avg_context')}
            className={`cursor-pointer rounded-full px-3 py-1 transition-all ${
              sortMode === 'avg_context'
                ? 'bg-white text-gray-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {t('tools.sortByAvgCtx')}
          </button>
        </div>
      </div>

      {/* 工具排行主体 */}
      {sortedItems.length === 0 ? (
        <div className="mt-5 rounded-xl bg-[#F7F8FA] px-4 py-8 text-center text-xs text-gray-400 dark:bg-[#1C2434] dark:text-slate-500">
          {t('tools.empty')}
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {visibleItems.map((item, idx) => {
            const metricVal =
              sortMode === 'avg_context' ? item.avgContextTokens : item.callCount;
            const widthPct = Math.max(2, (metricVal / maxBarValue) * 100);

            return (
              <div key={item.name} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-4 shrink-0 text-right font-mono text-[11px] text-gray-400 dark:text-slate-500">
                      {idx + 1}
                    </span>
                    <code className="truncate rounded-md bg-[#F7F8FA] px-2 py-0.5 font-mono text-[12px] font-medium text-gray-800 dark:bg-[#1C2434] dark:text-slate-200">
                      {item.name}
                    </code>
                    <span className="shrink-0 text-[11px] text-gray-400 dark:text-slate-500">
                      {formatPercent(item.share)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 tabular-nums text-[12px]">
                    <span className="font-semibold text-gray-900 dark:text-slate-100">
                      {formatNumber(item.callCount)}{' '}
                      <span className="font-normal text-gray-400 dark:text-slate-500">
                        {t('tools.callsUnit')}
                      </span>
                    </span>
                    <span
                      className="text-gray-600 dark:text-slate-400"
                      title={t('tools.avgCtxTooltip')}
                    >
                      {t('tools.avgCtx')}{' '}
                      <strong className="font-medium text-gray-800 dark:text-slate-200">
                        {formatCompactNumber(item.avgContextTokens)}
                      </strong>
                    </span>
                    <span
                      className="hidden text-gray-500 dark:text-slate-400 sm:inline"
                      title={t('tools.estTooltip')}
                    >
                      {t('model.estCost', {
                        amount: formatCurrency(item.attributedCost, currency),
                      })}
                    </span>
                  </div>
                </div>

                <div className="pl-6">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F3F6] dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        sortMode === 'avg_context'
                          ? 'bg-indigo-500/85 dark:bg-indigo-400'
                          : 'bg-[#3B82F6] dark:bg-blue-500'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-gray-200/80 bg-white px-3.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                {expanded ? (
                  <>
                    <span>{t('tools.collapse')}</span>
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    <span>{t('tools.expandAll', { count: sortedItems.length })}</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
