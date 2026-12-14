import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GitBranch,
  List,
  Network,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { CurrencyCode, SessionViewMode, TokenMode } from '../types';
import type { SessionBreakdownRow } from '../utils/aggregate';
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatPercent,
} from '../utils/format';
import {
  collectExpandableSessionIds,
  flattenVisibleSessionTree,
  type SessionTreeNode,
} from '../utils/insights';

interface TopSessionsTableProps {
  sessions: SessionBreakdownRow[];
  treeNodes?: SessionTreeNode[];
  currency: CurrencyCode;
  tokenMode: TokenMode;
  onSelectSession?: (sessionId: string) => void;
}

const DEFAULT_LIMIT = 20;

export function TopSessionsTable({
  sessions,
  treeNodes,
  currency,
  tokenMode,
  onSelectSession,
}: TopSessionsTableProps) {
  const { t } = useI18n();
  const hasTreeData = Boolean(treeNodes && treeNodes.length > 0);
  const [viewMode, setViewMode] = useState<SessionViewMode>('tree');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);

  const effectiveMode: SessionViewMode = hasTreeData ? viewMode : 'flat';

  const expandableIds = useMemo(
    () => (treeNodes ? collectExpandableSessionIds(treeNodes) : []),
    [treeNodes]
  );
  const hasSubagents = expandableIds.length > 0;

  const visibleRoots = useMemo(() => {
    if (!treeNodes) return [];
    return showAll ? treeNodes : treeNodes.slice(0, DEFAULT_LIMIT);
  }, [treeNodes, showAll]);

  const flattenedTreeRows = useMemo(
    () => flattenVisibleSessionTree(visibleRoots, expandedIds),
    [visibleRoots, expandedIds]
  );

  if (sessions.length === 0 && (!treeNodes || treeNodes.length === 0)) {
    return null;
  }

  const totalCount =
    effectiveMode === 'tree' && treeNodes ? treeNodes.length : sessions.length;
  const visibleFlatRows = showAll ? sessions : sessions.slice(0, DEFAULT_LIMIT);
  const hasMore = totalCount > DEFAULT_LIMIT;
  const allExpanded =
    hasSubagents && expandableIds.every((id) => expandedIds.has(id));

  const toggleExpand = (sessionId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  };

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(expandableIds));
    }
  };

  const tokenModeLabel =
    tokenMode === 'total'
      ? t('tokenMode.withCache')
      : t('tokenMode.nonCached');

  return (
    <section
      aria-label="Sessions and subagent attribution"
      className="rounded-2xl border border-gray-200/70 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-slate-800 dark:bg-[#131926]"
    >
      {/* 头部：标题 + 统计说明 + Tree/Flat 切换与展开全部 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-6 py-4 dark:border-slate-800">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            {t('sessions.title')}
          </h2>
          <span className="text-xs text-gray-400 dark:text-slate-500">
            {effectiveMode === 'tree' && treeNodes
              ? t('sessions.sortedByTree', {
                  mode: tokenModeLabel,
                  roots: treeNodes.length,
                  total: sessions.length,
                })
              : t('sessions.sortedByFlat', {
                  mode: tokenModeLabel,
                  total: sessions.length,
                })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {effectiveMode === 'tree' && hasSubagents && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-gray-200/80 bg-white px-3 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <GitBranch className="h-3 w-3 text-indigo-500 dark:text-indigo-400" />
              <span>
                {allExpanded
                  ? t('sessions.collapseAll')
                  : t('sessions.expandSubagents')}
              </span>
            </button>
          )}

          {hasTreeData && (
            <div
              role="group"
              aria-label="Session table view mode"
              className="flex items-center rounded-full bg-[#ECEEF2] p-0.5 text-xs font-medium dark:bg-[#1C2434]"
            >
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  effectiveMode === 'tree'
                    ? 'bg-white text-gray-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Network className="h-3 w-3" />
                <span>{t('sessions.treeView')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('flat')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  effectiveMode === 'flat'
                    ? 'bg-white text-gray-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <List className="h-3 w-3" />
                <span>{t('sessions.flatView')}</span>
              </button>
            </div>
          )}

          {hasMore && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              {showAll ? (
                <>
                  <span>{t('sessions.collapseTop', { limit: DEFAULT_LIMIT })}</span>
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <span>{t('sessions.viewAll', { count: totalCount })}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 表格主体 */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs font-medium text-gray-400 dark:border-slate-800 dark:text-slate-500">
              <th className="py-3 pl-6 pr-3">{t('sessions.colSession')}</th>
              <th className="px-3 py-3">{t('sessions.colProject')}</th>
              <th className="px-3 py-3">{t('sessions.colModel')}</th>
              <th className="px-3 py-3 text-right">{t('sessions.colRequests')}</th>
              <th className="px-3 py-3 text-right">{t('sessions.colNonCached')}</th>
              <th className="px-3 py-3 text-right">{t('sessions.colCacheRead')}</th>
              <th className="px-3 py-3 text-right">{t('sessions.colHitRate')}</th>
              <th className="px-3 py-3 text-right">{t('sessions.colEstCost')}</th>
              <th className="py-3 pl-3 pr-6 text-right">{t('sessions.colLastActive')}</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100/80 text-xs text-gray-700 dark:divide-slate-800/80 dark:text-slate-300">
            {effectiveMode === 'tree'
              ? flattenedTreeRows.map(({ node, hasChildren, isExpanded }) => {
                  const isOutside = node.projectName === 'Outside of Project';
                  const isChildRow = node.depth > 0;
                  const indentPx = Math.min(node.depth, 5) * 20;
                  const subtreeHint = hasChildren
                    ? t('sessions.subtreeHint', {
                        own: formatNumber(node.ownRequests),
                        descendants: node.descendantCount,
                      })
                    : undefined;

                  return (
                    <tr
                      key={node.sessionId}
                      onClick={() => onSelectSession?.(node.sessionId)}
                      className={`transition-colors hover:bg-[#F9FAFB] dark:hover:bg-slate-800/45 ${
                        isChildRow ? 'bg-[#FAFBFD]/70 dark:bg-slate-900/35' : ''
                      } ${onSelectSession ? 'cursor-pointer' : ''}`}
                    >
                      <td className="max-w-[340px] py-3.5 pl-6 pr-3">
                        <div
                          className="flex items-center gap-1.5"
                          style={{ paddingLeft: `${indentPx}px` }}
                        >
                          {isChildRow && (
                            <span
                              aria-hidden="true"
                              className="mr-0.5 h-3.5 w-2.5 shrink-0 rounded-bl border-b border-l border-gray-300/80 dark:border-slate-700"
                            />
                          )}

                          {hasChildren ? (
                            <button
                              type="button"
                              aria-label={
                                isExpanded
                                  ? `Collapse ${node.title}`
                                  : `Expand ${node.title}`
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(node.sessionId);
                              }}
                              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-200/70 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="h-5 w-5 shrink-0" aria-hidden="true" />
                          )}

                          <span
                            className={`truncate ${
                              isChildRow
                                ? 'font-normal text-gray-700 dark:text-slate-300'
                                : 'font-medium text-gray-900 dark:text-slate-100'
                            }`}
                            title={`${node.title} (${node.sessionId})`}
                          >
                            {node.title}
                          </span>

                          {node.agentName && (
                            <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                              {node.agentName}
                            </span>
                          )}

                          {hasChildren && (
                            <span
                              className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300"
                              title={subtreeHint}
                            >
                              {t('sessions.subagentsBadge', {
                                count: node.descendantCount,
                              })}
                            </span>
                          )}

                          {node.subtreeErrorCount > 0 && (
                            <span
                              className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:bg-rose-950/70 dark:text-rose-300"
                              title={t('drilldown.errors', {
                                count: node.subtreeErrorCount,
                              })}
                            >
                              {t('sessions.errBadge', {
                                count: node.subtreeErrorCount,
                              })}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-block max-w-[150px] truncate rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            isOutside
                              ? 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                          title={
                            node.inheritedProject
                              ? t('sessions.inheritedProjectHint', {
                                  project: node.projectName,
                                })
                              : node.projectName
                          }
                        >
                          {node.projectName}
                        </span>
                      </td>

                      <td className="px-3 py-3.5 text-gray-600 dark:text-slate-400">
                        <span className="whitespace-nowrap">
                          {node.primaryModelName}
                        </span>
                      </td>

                      <td
                        className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-800 dark:text-slate-200"
                        title={subtreeHint}
                      >
                        {formatNumber(node.subtreeRequests)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'non_cached'
                            ? 'font-semibold text-gray-900 dark:text-slate-100'
                            : 'text-gray-600 dark:text-slate-400'
                        }`}
                        title={subtreeHint}
                      >
                        {formatNumber(node.subtreeNonCachedTokens)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'total'
                            ? 'font-semibold text-gray-900 dark:text-slate-100'
                            : 'text-gray-600 dark:text-slate-400'
                        }`}
                        title={subtreeHint}
                      >
                        {formatNumber(node.subtreeCacheReadTokens)}
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right text-gray-600 dark:text-slate-400">
                        {formatPercent(node.subtreeCacheHitRate)}
                      </td>

                      <td
                        className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-900 dark:text-slate-100"
                        title={subtreeHint}
                      >
                        {formatCurrency(node.subtreeCost, currency)}
                      </td>

                      <td className="tabular-nums whitespace-nowrap py-3.5 pl-3 pr-6 text-right text-gray-400 dark:text-slate-500">
                        {formatDateTime(node.subtreeLastActiveAt)}
                      </td>
                    </tr>
                  );
                })
              : visibleFlatRows.map((row) => {
                  const isOutside = row.projectName === 'Outside of Project';
                  return (
                    <tr
                      key={row.sessionId}
                      onClick={() => onSelectSession?.(row.sessionId)}
                      className={`transition-colors hover:bg-[#F9FAFB] dark:hover:bg-slate-800/45 ${
                        onSelectSession ? 'cursor-pointer' : ''
                      }`}
                    >
                      <td className="max-w-[300px] py-3.5 pl-6 pr-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="truncate font-medium text-gray-900 dark:text-slate-100"
                            title={`${row.title} (${row.sessionId})`}
                          >
                            {row.title}
                          </span>
                          {row.agentName && (
                            <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                              {row.agentName}
                            </span>
                          )}
                          {row.errorCount > 0 && (
                            <span
                              className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:bg-rose-950/70 dark:text-rose-300"
                              title={t('drilldown.errors', { count: row.errorCount })}
                            >
                              {t('sessions.errBadge', { count: row.errorCount })}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-block max-w-[150px] truncate rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            isOutside
                              ? 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                          title={row.projectName}
                        >
                          {row.projectName}
                        </span>
                      </td>

                      <td className="px-3 py-3.5 text-gray-600 dark:text-slate-400">
                        <span className="whitespace-nowrap">
                          {row.primaryModelName}
                        </span>
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-800 dark:text-slate-200">
                        {formatNumber(row.requests)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'non_cached'
                            ? 'font-semibold text-gray-900 dark:text-slate-100'
                            : 'text-gray-600 dark:text-slate-400'
                        }`}
                      >
                        {formatNumber(row.nonCachedTokens)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'total'
                            ? 'font-semibold text-gray-900 dark:text-slate-100'
                            : 'text-gray-600 dark:text-slate-400'
                        }`}
                      >
                        {formatNumber(row.cacheReadTokens)}
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right text-gray-600 dark:text-slate-400">
                        {formatPercent(row.cacheHitRate)}
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-900 dark:text-slate-100">
                        {formatCurrency(row.estimatedCost, currency)}
                      </td>

                      <td className="tabular-nums whitespace-nowrap py-3.5 pl-3 pr-6 text-right text-gray-400 dark:text-slate-500">
                        {formatDateTime(row.lastActiveAt)}
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
