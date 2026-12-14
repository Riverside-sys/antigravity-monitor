import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GitBranch,
  List,
  Network,
} from 'lucide-react';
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

  return (
    <section
      aria-label="Sessions and subagent attribution"
      className="rounded-2xl border border-gray-200/70 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
    >
      {/* 头部：标题 + 统计说明 + Tree/Flat 切换与展开全部 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-6 py-4">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="text-sm font-semibold text-gray-900">
            Sessions & Subagents
          </h2>
          <span className="text-xs text-gray-400">
            按{tokenMode === 'total' ? '含缓存总 Token' : '非缓存 Token'}排序 ·{' '}
            {effectiveMode === 'tree' && treeNodes
              ? `${treeNodes.length} 个主会话（共 ${sessions.length} 个活跃会话）`
              : `共 ${sessions.length} 个会话`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {effectiveMode === 'tree' && hasSubagents && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-gray-200/80 bg-white px-3 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <GitBranch className="h-3 w-3 text-indigo-500" />
              <span>{allExpanded ? '全部收起' : '展开子代理'}</span>
            </button>
          )}

          {hasTreeData && (
            <div
              role="group"
              aria-label="Session table view mode"
              className="flex items-center rounded-full bg-[#ECEEF2] p-0.5 text-xs font-medium"
            >
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  effectiveMode === 'tree'
                    ? 'bg-white text-gray-900 shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Network className="h-3 w-3" />
                <span>Tree</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('flat')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  effectiveMode === 'flat'
                    ? 'bg-white text-gray-900 shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <List className="h-3 w-3" />
                <span>Flat</span>
              </button>
            </div>
          )}

          {hasMore && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-900"
            >
              {showAll ? (
                <>
                  <span>收起至 Top {DEFAULT_LIMIT}</span>
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <span>查看全部 {totalCount} 个</span>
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
            <tr className="border-b border-gray-100 text-xs font-medium text-gray-400">
              <th className="py-3 pl-6 pr-3">Session</th>
              <th className="px-3 py-3">Project</th>
              <th className="px-3 py-3">Primary Model</th>
              <th className="px-3 py-3 text-right">Requests</th>
              <th className="px-3 py-3 text-right">Non-cached</th>
              <th className="px-3 py-3 text-right">Cache Read</th>
              <th className="px-3 py-3 text-right">Hit Rate</th>
              <th className="px-3 py-3 text-right">Est. Cost</th>
              <th className="py-3 pl-3 pr-6 text-right">Last Active</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100/80 text-xs text-gray-700">
            {effectiveMode === 'tree'
              ? flattenedTreeRows.map(({ node, hasChildren, isExpanded }) => {
                  const isOutside = node.projectName === 'Outside of Project';
                  const isChildRow = node.depth > 0;
                  const indentPx = Math.min(node.depth, 5) * 20;
                  const subtreeHint = hasChildren
                    ? `整棵子树汇总（含自身 ${formatNumber(node.ownRequests)} req + ${node.descendantCount} 个子代理）`
                    : undefined;

                  return (
                    <tr
                      key={node.sessionId}
                      onClick={() => onSelectSession?.(node.sessionId)}
                      className={`transition-colors hover:bg-[#F9FAFB] ${
                        isChildRow ? 'bg-[#FAFBFD]/70' : ''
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
                              className="mr-0.5 h-3.5 w-2.5 shrink-0 rounded-bl border-b border-l border-gray-300/80"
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
                              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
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
                                ? 'font-normal text-gray-700'
                                : 'font-medium text-gray-900'
                            }`}
                            title={`${node.title} (${node.sessionId})`}
                          >
                            {node.title}
                          </span>

                          {node.agentName && (
                            <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500">
                              {node.agentName}
                            </span>
                          )}

                          {hasChildren && (
                            <span
                              className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-600"
                              title={subtreeHint}
                            >
                              +{node.descendantCount} subagents
                            </span>
                          )}

                          {node.subtreeErrorCount > 0 && (
                            <span
                              className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600"
                              title={`${node.subtreeErrorCount} errors`}
                            >
                              {node.subtreeErrorCount} err
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-block max-w-[150px] truncate rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            isOutside
                              ? 'bg-gray-100 text-gray-500'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                          title={
                            node.inheritedProject
                              ? `${node.projectName}（继承自主会话项目）`
                              : node.projectName
                          }
                        >
                          {node.projectName}
                        </span>
                      </td>

                      <td className="px-3 py-3.5 text-gray-600">
                        <span className="whitespace-nowrap">
                          {node.primaryModelName}
                        </span>
                      </td>

                      <td
                        className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-800"
                        title={subtreeHint}
                      >
                        {formatNumber(node.subtreeRequests)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'non_cached'
                            ? 'font-semibold text-gray-900'
                            : 'text-gray-600'
                        }`}
                        title={subtreeHint}
                      >
                        {formatNumber(node.subtreeNonCachedTokens)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'total'
                            ? 'font-semibold text-gray-900'
                            : 'text-gray-600'
                        }`}
                        title={subtreeHint}
                      >
                        {formatNumber(node.subtreeCacheReadTokens)}
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right text-gray-600">
                        {formatPercent(node.subtreeCacheHitRate)}
                      </td>

                      <td
                        className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-900"
                        title={subtreeHint}
                      >
                        {formatCurrency(node.subtreeCost, currency)}
                      </td>

                      <td className="tabular-nums whitespace-nowrap py-3.5 pl-3 pr-6 text-right text-gray-400">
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
                      className={`transition-colors hover:bg-[#F9FAFB] ${
                        onSelectSession ? 'cursor-pointer' : ''
                      }`}
                    >
                      <td className="max-w-[300px] py-3.5 pl-6 pr-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="truncate font-medium text-gray-900"
                            title={`${row.title} (${row.sessionId})`}
                          >
                            {row.title}
                          </span>
                          {row.agentName && (
                            <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500">
                              {row.agentName}
                            </span>
                          )}
                          {row.errorCount > 0 && (
                            <span
                              className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600"
                              title={`${row.errorCount} errors`}
                            >
                              {row.errorCount} err
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-block max-w-[150px] truncate rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            isOutside
                              ? 'bg-gray-100 text-gray-500'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                          title={row.projectName}
                        >
                          {row.projectName}
                        </span>
                      </td>

                      <td className="px-3 py-3.5 text-gray-600">
                        <span className="whitespace-nowrap">
                          {row.primaryModelName}
                        </span>
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-800">
                        {formatNumber(row.requests)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'non_cached'
                            ? 'font-semibold text-gray-900'
                            : 'text-gray-600'
                        }`}
                      >
                        {formatNumber(row.nonCachedTokens)}
                      </td>

                      <td
                        className={`tabular-nums px-3 py-3.5 text-right ${
                          tokenMode === 'total'
                            ? 'font-semibold text-gray-900'
                            : 'text-gray-600'
                        }`}
                      >
                        {formatNumber(row.cacheReadTokens)}
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right text-gray-600">
                        {formatPercent(row.cacheHitRate)}
                      </td>

                      <td className="tabular-nums px-3 py-3.5 text-right font-medium text-gray-900">
                        {formatCurrency(row.estimatedCost, currency)}
                      </td>

                      <td className="tabular-nums whitespace-nowrap py-3.5 pl-3 pr-6 text-right text-gray-400">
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
