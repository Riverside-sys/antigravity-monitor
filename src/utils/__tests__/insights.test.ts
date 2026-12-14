import { describe, expect, it } from 'vitest';
import type { SessionSummary, UsageEvent } from '../../types';
import { DEFAULT_PRICING_CONFIG } from '../aggregate';
import {
  buildActivityHeatmap,
  buildSessionDrilldown,
  buildSessionTree,
  buildToolAnalytics,
  collectExpandableSessionIds,
  filterEventsByProject,
  flattenVisibleSessionTree,
} from '../insights';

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
    ...(partial.toolNames ? { toolNames: partial.toolNames } : {}),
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

describe('insights: tool analytics', () => {
  it('aggregates tool counts, proportional token/cost attribution, and average context size', () => {
    const events: UsageEvent[] = [
      makeEvent({
        id: 's1:1',
        createdAt: '2026-12-14T10:00:00Z',
        inputTokens: 4000,
        cacheReadTokens: 6000, // context = 10000
        outputTokens: 1000, // non_cached = 5000
        toolCallsCount: 2,
        toolNames: ['read_file', 'edit_file'], // 50% each
      }),
      makeEvent({
        id: 's1:2',
        createdAt: '2026-12-14T10:01:00Z',
        inputTokens: 2000,
        cacheReadTokens: 18000, // context = 20000
        outputTokens: 1000, // non_cached = 3000
        toolCallsCount: 2,
        toolNames: ['read_file', 'read_file'], // 100% read_file in 1 step
      }),
      makeEvent({
        id: 's1:3',
        createdAt: '2026-12-14T10:02:00Z',
        inputTokens: 1000,
        cacheReadTokens: 0,
        outputTokens: 200,
        toolCallsCount: 0,
      }),
    ];

    const stats = buildToolAnalytics(events, DEFAULT_PRICING_CONFIG, 'non_cached');
    expect(stats.totalToolCalls).toBe(4);
    expect(stats.uniqueTools).toBe(2);
    expect(stats.stepsWithTools).toBe(2);
    expect(stats.totalRequestSteps).toBe(3);
    expect(stats.toolStepRate).toBeCloseTo(2 / 3, 5);

    const readItem = stats.items[0];
    const editItem = stats.items[1];
    expect(readItem.name).toBe('read_file');
    expect(readItem.callCount).toBe(3);
    expect(readItem.share).toBeCloseTo(0.75, 5);
    expect(readItem.stepCount).toBe(2);
    // avgContextTokens = (10000 + 20000) / 2 = 15000
    expect(readItem.avgContextTokens).toBe(15000);
    // attributedTokens = 5000 * 0.5 + 3000 * 1.0 = 5500
    expect(readItem.attributedTokens).toBeCloseTo(5500, 5);

    expect(editItem.name).toBe('edit_file');
    expect(editItem.callCount).toBe(1);
    expect(editItem.stepCount).toBe(1);
    expect(editItem.avgContextTokens).toBe(10000);
    expect(editItem.attributedTokens).toBeCloseTo(2500, 5);

    // Sum of attributed tokens must equal exact total of steps with tools (5000 + 3000 = 8000)
    const sumAttributed = stats.items.reduce((s, it) => s + it.attributedTokens, 0);
    expect(sumAttributed).toBeCloseTo(8000, 5);
  });

  it('returns empty items cleanly when no events contain toolNames', () => {
    const stats = buildToolAnalytics(
      [makeEvent({ id: 's1:1', createdAt: '2026-12-14T10:00:00Z' })],
      DEFAULT_PRICING_CONFIG,
      'non_cached'
    );
    expect(stats.items).toEqual([]);
    expect(stats.totalToolCalls).toBe(0);
    expect(stats.toolStepRate).toBe(0);
  });
});

describe('insights: session parent-child attribution tree', () => {
  it('rolls up multi-level Teamwork subagent trees and preserves container parents without own events', () => {
    const sessions: Record<string, SessionSummary> = {
      root: {
        sessionId: 'root',
        title: 'Main Task',
        workspaceUris: ['d:/proj'],
        projectName: 'proj',
        lastActiveAt: '2026-12-14T10:00:00Z',
        firstActiveAt: '2026-12-14T10:00:00Z',
        hasTranscript: true,
        nestingDepth: 0,
        rootSessionId: 'root',
      },
      lead: {
        sessionId: 'lead',
        title: '[teamwork] lead',
        agentName: 'teamwork',
        parentConversationId: 'root',
        workspaceUris: ['d:/proj'],
        projectName: 'proj',
        inheritedProject: true,
        lastActiveAt: '2026-12-14T10:05:00Z',
        firstActiveAt: '2026-12-14T10:01:00Z',
        hasTranscript: true,
        nestingDepth: 1,
        rootSessionId: 'root',
      },
      worker1: {
        sessionId: 'worker1',
        title: '[teamwork_worker] w1',
        agentName: 'teamwork_worker',
        parentConversationId: 'lead',
        workspaceUris: ['d:/proj'],
        projectName: 'proj',
        inheritedProject: true,
        lastActiveAt: '2026-12-14T10:10:00Z',
        firstActiveAt: '2026-12-14T10:06:00Z',
        hasTranscript: true,
        nestingDepth: 2,
        rootSessionId: 'root',
      },
      solo: {
        sessionId: 'solo',
        title: 'Solo Chat',
        workspaceUris: [],
        projectName: 'Outside of Project',
        lastActiveAt: '2026-12-14T11:00:00Z',
        firstActiveAt: '2026-12-14T11:00:00Z',
        hasTranscript: true,
        nestingDepth: 0,
        rootSessionId: 'solo',
      },
    };

    // Intentionally give `lead` NO events in current window to verify container preservation
    const events: UsageEvent[] = [
      makeEvent({
        id: 'root:1',
        sessionId: 'root',
        createdAt: '2026-12-14T10:00:00Z',
        inputTokens: 1000,
        outputTokens: 200,
        cacheReadTokens: 0,
      }),
      makeEvent({
        id: 'worker1:1',
        sessionId: 'worker1',
        createdAt: '2026-12-14T10:10:00Z',
        inputTokens: 3000,
        outputTokens: 500,
        cacheReadTokens: 6000,
      }),
      makeEvent({
        id: 'solo:1',
        sessionId: 'solo',
        createdAt: '2026-12-14T11:00:00Z',
        inputTokens: 500,
        outputTokens: 100,
        cacheReadTokens: 0,
      }),
    ];

    const roots = buildSessionTree(
      events,
      sessions,
      DEFAULT_PRICING_CONFIG,
      'non_cached'
    );

    // 2 root sessions: root (subtree non_cached = 1200 + 3500 = 4700) ranked above solo (600)
    expect(roots).toHaveLength(2);
    expect(roots[0].sessionId).toBe('root');
    expect(roots[0].descendantCount).toBe(2);
    expect(roots[0].ownNonCachedTokens).toBe(1200);
    expect(roots[0].subtreeNonCachedTokens).toBe(4700);
    expect(roots[0].subtreeCacheReadTokens).toBe(6000);
    // subtree hit rate = 6000 / (1000 + 3000 + 6000) = 0.6
    expect(roots[0].subtreeCacheHitRate).toBeCloseTo(0.6, 5);
    expect(roots[0].subtreeRequests).toBe(2);
    expect(roots[0].subtreeLastActiveAt).toBe('2026-12-14T10:10:00Z');

    // Container node `lead` is preserved at depth 1 with worker1 at depth 2
    expect(roots[0].children).toHaveLength(1);
    const leadNode = roots[0].children[0];
    expect(leadNode.sessionId).toBe('lead');
    expect(leadNode.depth).toBe(1);
    expect(leadNode.ownRequests).toBe(0);
    expect(leadNode.subtreeRequests).toBe(1);
    expect(leadNode.children[0].sessionId).toBe('worker1');
    expect(leadNode.children[0].depth).toBe(2);

    // Flatten with collapsed vs expanded
    const collapsedRows = flattenVisibleSessionTree(roots, new Set());
    expect(collapsedRows.map((r) => r.node.sessionId)).toEqual(['root', 'solo']);

    const allExpandable = collectExpandableSessionIds(roots);
    expect(allExpandable).toEqual(['root', 'lead']);
    const expandedRows = flattenVisibleSessionTree(roots, new Set(allExpandable));
    expect(expandedRows.map((r) => r.node.sessionId)).toEqual([
      'root',
      'lead',
      'worker1',
      'solo',
    ]);
  });
});

describe('insights: session drilldown diagnostics', () => {
  it('detects model switches, cache miss spikes, peak context, tool usage, and parent/child links', () => {
    const sessions: Record<string, SessionSummary> = {
      parent1: {
        sessionId: 'parent1',
        title: 'Root Session',
        workspaceUris: ['d:/app'],
        projectName: 'app',
        lastActiveAt: '2026-12-14T10:15:00Z',
        firstActiveAt: '2026-12-14T10:00:00Z',
        hasTranscript: true,
      },
      child1: {
        sessionId: 'child1',
        title: '[teamwork_worker] child1',
        agentName: 'teamwork_worker',
        parentConversationId: 'parent1',
        workspaceUris: ['d:/app'],
        projectName: 'app',
        inheritedProject: true,
        lastActiveAt: '2026-12-14T10:12:00Z',
        firstActiveAt: '2026-12-14T10:05:00Z',
        hasTranscript: true,
      },
    };

    const events: UsageEvent[] = [
      // Step 1: cold start (should NOT trigger cacheMissSpike)
      makeEvent({
        id: 'parent1:1',
        sessionId: 'parent1',
        stepIndex: 1,
        createdAt: '2026-12-14T10:00:00Z',
        model: 'gemini-4-neon-high',
        inputTokens: 10000,
        cacheReadTokens: 0,
        outputTokens: 300,
        toolCallsCount: 1,
        toolNames: ['read_file'],
      }),
      // Step 2: high cache hit (90%)
      makeEvent({
        id: 'parent1:2',
        sessionId: 'parent1',
        stepIndex: 2,
        createdAt: '2026-12-14T10:02:00Z',
        model: 'gemini-4-neon-high',
        inputTokens: 1200,
        cacheReadTokens: 10800,
        outputTokens: 400,
        toolCallsCount: 2,
        toolNames: ['read_file', 'edit_file'],
      }),
      // Step 3: model switch + cache miss spike (0% cache hit, 14000 fresh input)
      makeEvent({
        id: 'parent1:3',
        sessionId: 'parent1',
        stepIndex: 3,
        createdAt: '2026-12-14T10:05:00Z',
        model: 'gemini-4-hydrogen-high',
        inputTokens: 14000,
        cacheReadTokens: 0,
        outputTokens: 600,
        toolCallsCount: 1,
        toolNames: ['run_command'],
      }),
    ];

    const detail = buildSessionDrilldown(
      'parent1',
      events,
      sessions,
      DEFAULT_PRICING_CONFIG,
      'non_cached'
    );

    expect(detail).not.toBeNull();
    expect(detail!.totalRequests).toBe(3);
    expect(detail!.peakContextTokens).toBe(14000);
    expect(detail!.modelSwitches).toBe(1);
    expect(detail!.cacheMissSpikes).toBe(1);
    expect(detail!.durationMs).toBe(5 * 60 * 1000);
    expect(detail!.steps[0].cacheMissSpike).toBe(false);
    expect(detail!.steps[1].modelChanged).toBe(false);
    expect(detail!.steps[2].modelChanged).toBe(true);
    expect(detail!.steps[2].cacheMissSpike).toBe(true);
    expect(detail!.toolAnalytics.totalToolCalls).toBe(4);
    expect(detail!.toolAnalytics.items[0].name).toBe('read_file');
    expect(detail!.childSessions).toHaveLength(1);
    expect(detail!.childSessions[0].sessionId).toBe('child1');
    expect(detail!.parentSession).toBeNull();

    const childDetail = buildSessionDrilldown(
      'child1',
      events,
      sessions,
      DEFAULT_PRICING_CONFIG,
      'non_cached'
    );
    expect(childDetail?.parentSession?.sessionId).toBe('parent1');
  });
});
