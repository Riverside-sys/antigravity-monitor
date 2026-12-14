import { useState } from 'react';
import { CalendarDays, Clock, Flame } from 'lucide-react';
import type { CurrencyCode, HeatmapViewMode, TokenMode } from '../types';
import {
  formatCompactNumber,
  formatCurrency,
  formatNumber,
} from '../utils/format';
import {
  WEEKDAY_LABELS,
  type ActivityHeatmapData,
  type HeatmapIntensity,
} from '../utils/insights';

interface ActivityHeatmapProps {
  data: ActivityHeatmapData;
  currency: CurrencyCode;
  tokenMode: TokenMode;
  selectedDateKey?: string | null;
  onSelectDate?: (dateKey: string) => void;
}

const LEVEL_CLASSES: Record<HeatmapIntensity, string> = {
  0: 'bg-[#EBEDF0]',
  1: 'bg-[#DBEAFE]',
  2: 'bg-[#93C5FD]',
  3: 'bg-[#3B82F6]',
  4: 'bg-[#1D4ED8]',
};

interface HoverInfo {
  title: string;
  tokens: number;
  requests: number;
  cost: number;
  clickable?: boolean;
}

export function ActivityHeatmap({
  data,
  currency,
  tokenMode,
  selectedDateKey,
  onSelectDate,
}: ActivityHeatmapProps) {
  const [viewMode, setViewMode] = useState<HeatmapViewMode>('calendar');
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const monthLabelByWeek = new Map<number, string>();
  for (const item of data.monthLabels) {
    monthLabelByWeek.set(item.weekIndex, item.label);
  }

  return (
    <section className="rounded-2xl border border-gray-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
      {/* 卡片头部：标题 + 迷你徽章 + 视图胶囊切换 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-semibold text-gray-900">
              Activity Heatmap
            </h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">
              {tokenMode === 'total' ? 'Include Cache' : 'Non-cached'}
            </span>
          </div>

          {/* 3 个核心洞察徽章 */}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8FA] px-2.5 py-1">
              <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
              <span>
                Active{' '}
                <strong className="font-semibold text-gray-800">
                  {data.activeDays}
                </strong>{' '}
                days
              </span>
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8FA] px-2.5 py-1">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              <span>
                Streak{' '}
                <strong className="font-semibold text-gray-800">
                  {data.currentStreak}d
                </strong>
                {data.longestStreak > data.currentStreak && (
                  <span className="ml-1 text-gray-400">
                    (Best {data.longestStreak}d)
                  </span>
                )}
              </span>
            </span>

            {data.peakSlot && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8FA] px-2.5 py-1">
                <Clock className="h-3.5 w-3.5 text-indigo-500" />
                <span>
                  Peak{' '}
                  <strong className="font-semibold text-gray-800">
                    {data.peakSlot.label}
                  </strong>
                </span>
              </span>
            )}
          </div>
        </div>

        {/* 右上角双视图胶囊切换 */}
        <div
          role="group"
          aria-label="Heatmap view mode"
          className="flex items-center rounded-full bg-[#ECEEF2] p-1 text-xs font-medium"
        >
          <button
            type="button"
            onClick={() => {
              setViewMode('calendar');
              setHoverInfo(null);
            }}
            className={`cursor-pointer rounded-full px-3 py-1 transition-all ${
              viewMode === 'calendar'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            Calendar (16w)
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('hourly');
              setHoverInfo(null);
            }}
            className={`cursor-pointer rounded-full px-3 py-1 transition-all ${
              viewMode === 'hourly'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            Peak Hours (7×24)
          </button>
        </div>
      </div>

      {/* 主体网格区域 */}
      <div className="mt-5 overflow-x-auto pb-1">
        {viewMode === 'calendar' ? (
          <div className="min-w-[540px]">
            {/* 月份标签行 */}
            <div className="mb-1.5 flex items-center pl-10">
              <div
                className="grid flex-1 gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${data.weeks.length}, minmax(0, 1fr))`,
                }}
              >
                {data.weeks.map((_, weekIdx) => (
                  <div
                    key={weekIdx}
                    className="truncate text-[11px] font-medium text-gray-400"
                  >
                    {monthLabelByWeek.get(weekIdx) ?? ''}
                  </div>
                ))}
              </div>
            </div>

            {/* 7 行星期 × 16 列周网格 */}
            <div className="flex gap-2">
              <div className="grid w-8 shrink-0 grid-rows-7 gap-1.5 text-[11px] text-gray-400">
                {WEEKDAY_LABELS.map((day, idx) => (
                  <div key={day} className="flex h-4 items-center leading-none">
                    {idx % 2 === 0 ? day : ''}
                  </div>
                ))}
              </div>

              <div
                className="grid flex-1 gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${data.weeks.length}, minmax(0, 1fr))`,
                }}
              >
                {data.weeks.map((week, weekIdx) => (
                  <div key={weekIdx} className="grid grid-rows-7 gap-1.5">
                    {week.map((cell) => {
                      if (!cell.inRange) {
                        return (
                          <div
                            key={cell.dateKey}
                            className="h-4 w-full rounded-[4px] bg-transparent"
                            aria-hidden="true"
                          />
                        );
                      }

                      const hasActivity = cell.tokens > 0 || cell.requests > 0;
                      const isSelected = selectedDateKey === cell.dateKey;

                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          disabled={!hasActivity || !onSelectDate}
                          onClick={() => {
                            if (hasActivity && onSelectDate) {
                              onSelectDate(cell.dateKey);
                            }
                          }}
                          onMouseEnter={() =>
                            setHoverInfo({
                              title: cell.dateKey,
                              tokens: cell.tokens,
                              requests: cell.requests,
                              cost: cell.cost,
                              clickable: hasActivity && Boolean(onSelectDate),
                            })
                          }
                          onMouseLeave={() => setHoverInfo(null)}
                          aria-label={`${cell.dateKey}: ${formatNumber(cell.tokens)} tokens, ${cell.requests} requests`}
                          className={`h-4 w-full rounded-[4px] transition-all ${
                            LEVEL_CLASSES[cell.level]
                          } ${
                            hasActivity && onSelectDate
                              ? 'cursor-pointer hover:ring-2 hover:ring-blue-400/70'
                              : 'cursor-default'
                          } ${
                            isSelected
                              ? 'ring-2 ring-gray-900 ring-offset-1'
                              : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="min-w-[640px]">
            {/* 小时标签行 */}
            <div className="mb-1.5 flex items-center pl-10">
              <div
                className="grid flex-1 gap-1"
                style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <div
                    key={hour}
                    className="text-center text-[10px] font-medium text-gray-400"
                  >
                    {hour % 3 === 0 ? String(hour).padStart(2, '0') : ''}
                  </div>
                ))}
              </div>
            </div>

            {/* 7 行星期 × 24 小时矩阵 */}
            <div className="space-y-1">
              {data.hourlyMatrix.map((row, dow) => (
                <div key={WEEKDAY_LABELS[dow]} className="flex items-center gap-2">
                  <span className="w-8 shrink-0 text-[11px] text-gray-400">
                    {WEEKDAY_LABELS[dow]}
                  </span>
                  <div
                    className="grid flex-1 gap-1"
                    style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
                  >
                    {row.map((cell) => {
                      const hh = String(cell.hour).padStart(2, '0');
                      return (
                        <div
                          key={`${dow}-${cell.hour}`}
                          onMouseEnter={() =>
                            setHoverInfo({
                              title: `${WEEKDAY_LABELS[dow]} ${hh}:00 – ${hh}:59`,
                              tokens: cell.tokens,
                              requests: cell.requests,
                              cost: cell.cost,
                            })
                          }
                          onMouseLeave={() => setHoverInfo(null)}
                          aria-label={`${WEEKDAY_LABELS[dow]} ${hh}:00: ${formatNumber(cell.tokens)} tokens`}
                          className={`h-5 w-full rounded-[4px] transition-transform hover:scale-110 ${
                            LEVEL_CLASSES[cell.level]
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 底部实时悬浮详情条 + 色阶图例 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs">
        <div className="min-h-[20px] text-gray-500">
          {hoverInfo ? (
            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
              <strong className="font-semibold text-gray-900">
                {hoverInfo.title}
              </strong>
              <span>
                {formatCompactNumber(hoverInfo.tokens)} tokens (
                {formatNumber(hoverInfo.tokens)})
              </span>
              <span>{hoverInfo.requests} requests</span>
              <span>{formatCurrency(hoverInfo.cost, currency)}</span>
              {hoverInfo.clickable && (
                <span className="text-blue-600">· 点击筛选该日</span>
              )}
            </span>
          ) : (
            <span className="text-gray-400">
              {viewMode === 'calendar'
                ? '悬停方格查看当日用量，点击有数据的日期可快捷筛选该日'
                : '按当前时间与项目筛选统计一周内各时段活跃强度（本地时间）'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as HeatmapIntensity[]).map((lvl) => (
            <span
              key={lvl}
              className={`h-3 w-3 rounded-[3px] ${LEVEL_CLASSES[lvl]}`}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  );
}
