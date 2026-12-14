import { describe, expect, it } from 'vitest';
import type { SessionSummary, UsageEvent } from '../../types';
import { DEFAULT_PRICING_CONFIG } from '../aggregate';
import { buildActivityHeatmap, filterEventsByProject } from '../insights';

function makeEvent(partial: Partial<UsageEvent> & { createdAt: string }): UsageEvent {
  return {
    id: partial.id ?? `s1:${partial.stepIndex ?? 1}`,
    sessionId: partial.sessionId ?? 's1',
    stepIndex: partial.stepIndex ?? 1,
    type: partial.type ?? 'PLANNER_RESPONSE',
    model: partial.model ?? 'gemini-4-hydrogen-high',
    inputTokens: partial.inputTokens ?? 1000,
    outputTokens: partial.outputTokens ?? 200,
    cacheReadTokens: partial.cacheReadTokens ?? 0,
    createdAt: partial.createdAt,
    status: partial.status ?? 'DONE',
    toolCallsCount: partial.toolCallsCount ?? 0,
  };
}

describe('insights: activity heatmap', () => {
  it('builds a 16-week calendar grid, calculates streaks accurately, and handles tokenMode', () => {
    // 2026-12-14 is Monday (local time)
    const now = new Date(2026, 11, 14, 15, 0, 0);

    const events: UsageEvent[] = [
      // 3-day current streak ending today: Dec 12, Dec 13, Dec 14
      makeEvent({
        id: 's1:1',
        createdAt: new Date(2026, 11, 12, 10, 0, 0).toISOString(),
        inputTokens: 1000,
        outputTokens: 100,
        cacheReadTokens: 5000,
      }),
      makeEvent({
        id: 's1:2',
        createdAt: new Date(2026, 11, 13, 14, 0, 0).toISOString(),
        inputTokens: 2000,
        outputTokens: 300,
        cacheReadTokens: 1000,
      }),
      makeEvent({
        id: 's1:3',
        createdAt: new Date(2026, 11, 14, 14, 30, 0).toISOString(),
        inputTokens: 4000,
        outputTokens: 500,
        cacheReadTokens: 500,
      }),
      // Earlier 2-day run: Dec 1, Dec 2
      makeEvent({
        id: 's1:4',
        createdAt: new Date(2026, 11, 1, 9, 0, 0).toISOString(),
        inputTokens: 500,
        outputTokens: 50,
        cacheReadTokens: 0,
      }),
      makeEvent({
        id: 's1:5',
        createdAt: new Date(2026, 11, 2, 9, 0, 0).toISOString(),
        inputTokens: 600,
        outputTokens: 60,
        cacheReadTokens: 0,
      }),
    ];

    const nonCached = buildActivityHeatmap(
      events,
      events,
      DEFAULT_PRICING_CONFIG,
      'non_cached',
      now,
      16
    );

    expect(nonCached.weeks).toHaveLength(16);
    expect(nonCached.weeks[0]).toHaveLength(7);
    expect(nonCached.activeDays).toBe(5);
    expect(nonCached.currentStreak).toBe(3);
    expect(nonCached.longestStreak).toBe(3);
    // Non-cached: Dec 14 has 4500 tokens (highest)
    expect(nonCached.busiestDay?.dateKey).toBe('2026-12-14');
    expect(nonCached.busiestDay?.tokens).toBe(4500);
    // Peak slot: Monday (Dec 14) 14:00
    expect(nonCached.peakSlot?.label).toBe('Mon 14:00');
    expect(nonCached.peakSlot?.tokens).toBe(4500);

    // Include cache: Dec 12 has 1000 + 100 + 5000 = 6100 tokens -> becomes busiest day!
    const withCache = buildActivityHeatmap(
      events,
      events,
      DEFAULT_PRICING_CONFIG,
      'total',
      now,
      16
    );
    expect(withCache.busiestDay?.dateKey).toBe('2026-12-12');
    expect(withCache.busiestDay?.tokens).toBe(6100);
    expect(withCache.peakSlot?.label).toBe('Sat 10:00');
  });

  it('keeps currentStreak alive when active yesterday even if today has no events yet', () => {
    const now = new Date(2026, 11, 14, 9, 0, 0);
    const events: UsageEvent[] = [
      makeEvent({
        id: 's1:1',
        createdAt: new Date(2026, 11, 12, 11, 0, 0).toISOString(),
      }),
      makeEvent({
        id: 's1:2',
        createdAt: new Date(2026, 11, 13, 18, 0, 0).toISOString(),
      }),
    ];

    const result = buildActivityHeatmap(
      events,
      events,
      DEFAULT_PRICING_CONFIG,
      'non_cached',
      now
    );

    expect(result.currentStreak).toBe(2);
    expect(result.longestStreak).toBe(2);
  });

  it('filters events cleanly by project before building calendar heatmap', () => {
    const sessions: Record<string, SessionSummary> = {
      s1: {
        sessionId: 's1',
        title: 'A',
        workspaceUris: [],
        projectName: 'alpha',
        lastActiveAt: '2026-12-14T10:00:00Z',
        firstActiveAt: '2026-12-14T10:00:00Z',
        hasTranscript: true,
      },
      s2: {
        sessionId: 's2',
        title: 'B',
        workspaceUris: [],
        projectName: 'beta',
        lastActiveAt: '2026-12-14T11:00:00Z',
        firstActiveAt: '2026-12-14T11:00:00Z',
        hasTranscript: true,
      },
    };
    const events = [
      makeEvent({ id: 's1:1', sessionId: 's1', createdAt: '2026-12-14T10:00:00Z' }),
      makeEvent({ id: 's2:1', sessionId: 's2', createdAt: '2026-12-14T11:00:00Z' }),
    ];

    expect(filterEventsByProject(events, sessions, 'ALL')).toHaveLength(2);
    expect(filterEventsByProject(events, sessions, 'alpha')).toHaveLength(1);
    expect(filterEventsByProject(events, sessions, 'alpha')[0].sessionId).toBe('s1');
  });
});
