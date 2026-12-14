import { useI18n } from '../i18n';
import type { CurrencyCode, KpiViewMode, TokenMode } from '../types';
import type { KpiStats } from '../utils/aggregate';
import {
  formatCompactNumber,
  formatCurrency,
  formatNumber,
  formatPercent,
} from '../utils/format';

interface KpiCardsProps {
  kpi: KpiStats;
  currency: CurrencyCode;
  tokenMode: TokenMode;
  kpiView: KpiViewMode;
}

export function KpiCards({ kpi, currency, tokenMode, kpiView }: KpiCardsProps) {
  const { t } = useI18n();
  const showCost = kpiView === 'all' || kpiView === 'cost';
  const showCache = kpiView === 'all' || kpiView === 'cache';
  const cardCount = (showCost ? 1 : 0) + (showCache ? 1 : 0) + 2;

  const gridColsClass =
    cardCount === 4
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
      : 'grid-cols-1 md:grid-cols-3';

  const inputPct = Math.round(kpi.inputShare * 1000) / 10;
  const outputPct = Math.round(kpi.outputShare * 1000) / 10;
  const cachePct = Math.max(0, Math.round((100 - inputPct - outputPct) * 10) / 10);
  const hasAnyToken = kpi.totalWithCacheTokens > 0;

  return (
    <section
      aria-label="Key performance indicators"
      className={`grid gap-4 ${gridColsClass}`}
    >
      {showCost && (
        <div className="flex flex-col justify-between rounded-2xl border border-gray-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-slate-800 dark:bg-[#131926]">
          <div>
            <div className="text-sm font-medium text-gray-500 dark:text-slate-400">
              {t('kpi.estimatedCost')}
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="tabular-nums text-[30px] leading-tight font-semibold tracking-tight text-gray-900 dark:text-slate-100">
                {formatCurrency(kpi.totalCost, currency)}
              </span>
              <span className="text-sm font-normal text-gray-400 dark:text-slate-500">
                {currency}
              </span>
            </div>
          </div>
          <div className="mt-3 text-xs text-gray-500 dark:text-slate-400">
            <span className="tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
              {t('kpi.cacheSaved', {
                amount: formatCurrency(kpi.totalCacheSaved, currency),
              })}
            </span>
          </div>
        </div>
      )}

      {showCache && (
        <div className="flex flex-col justify-between rounded-2xl border border-gray-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-slate-800 dark:bg-[#131926]">
          <div>
            <div className="text-sm font-medium text-gray-500 dark:text-slate-400">
              {t('kpi.cacheActivity')}
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="tabular-nums text-[30px] leading-tight font-semibold tracking-tight text-gray-900 dark:text-slate-100">
                {formatPercent(kpi.cacheHitRate)}
              </span>
              <span className="text-sm font-normal text-gray-400 dark:text-slate-500">
                {t('kpi.hitRate')}
              </span>
            </div>
          </div>
          <div className="mt-3 text-xs text-gray-500 dark:text-slate-400">
            {t('kpi.sessionsAndProjects', {
              sessions: formatNumber(kpi.activeSessions),
              projects: formatNumber(kpi.coveredProjects),
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between rounded-2xl border border-gray-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-slate-800 dark:bg-[#131926]">
        <div>
          <div className="text-sm font-medium text-gray-500 dark:text-slate-400">
            {t('kpi.modelRequests')}
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="tabular-nums text-[30px] leading-tight font-semibold tracking-tight text-gray-900 dark:text-slate-100">
              {formatNumber(kpi.totalRequests)}
            </span>
            <span className="text-sm font-normal text-gray-400 dark:text-slate-500">
              {t('kpi.requestsUnit')}
            </span>
          </div>
        </div>
        <div className="mt-3 text-xs">
          {kpi.errorCount > 0 ? (
            <span className="tabular-nums font-medium text-rose-600 dark:text-rose-400">
              {t('kpi.failedCount', { count: formatNumber(kpi.errorCount) })}
            </span>
          ) : (
            <span className="tabular-nums text-gray-400 dark:text-slate-500">
              {t('kpi.zeroErrors')}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col justify-between rounded-2xl border border-gray-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-slate-800 dark:bg-[#131926]">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-gray-500 dark:text-slate-400">
              {t('kpi.tokens')}
            </span>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-slate-800 dark:text-slate-400">
              {tokenMode === 'total'
                ? t('tokenMode.withCache')
                : t('tokenMode.nonCached')}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="tabular-nums text-[30px] leading-tight font-semibold tracking-tight text-gray-900 dark:text-slate-100">
              {formatNumber(kpi.displayTokens)}
            </span>
          </div>
        </div>

        {/* Input / Output / Cache 分项比例条 */}
        <div className="mt-3 space-y-1.5">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
            {hasAnyToken && (
              <>
                <div
                  style={{ width: `${inputPct}%` }}
                  className="bg-blue-500 transition-all duration-300"
                  title={`${t('kpi.inShort')}: ${formatNumber(kpi.inputTokens)}`}
                />
                <div
                  style={{ width: `${outputPct}%` }}
                  className="bg-indigo-500 transition-all duration-300"
                  title={`${t('kpi.outShort')}: ${formatNumber(kpi.outputTokens)}`}
                />
                <div
                  style={{ width: `${cachePct}%` }}
                  className="bg-sky-300 transition-all duration-300 dark:bg-sky-400"
                  title={`${t('kpi.cacheShort')}: ${formatNumber(kpi.cacheReadTokens)}`}
                />
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              {t('kpi.inShort')}{' '}
              <span className="tabular-nums font-medium text-gray-700 dark:text-slate-200">
                {formatCompactNumber(kpi.inputTokens)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              {t('kpi.outShort')}{' '}
              <span className="tabular-nums font-medium text-gray-700 dark:text-slate-200">
                {formatCompactNumber(kpi.outputTokens)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300 dark:bg-sky-400" />
              {t('kpi.cacheShort')}{' '}
              <span className="tabular-nums font-medium text-gray-700 dark:text-slate-200">
                {formatCompactNumber(kpi.cacheReadTokens)}
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
