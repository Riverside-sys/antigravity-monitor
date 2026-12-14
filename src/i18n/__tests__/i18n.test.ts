import { describe, expect, it } from 'vitest';
import { translate, translations, type MessageKey } from '../index';

describe('i18n dictionary & interpolation', () => {
  it('keeps en and zh keys 100% aligned with non-empty values', () => {
    const enKeys = Object.keys(translations.en).sort();
    const zhKeys = Object.keys(translations.zh).sort();
    expect(zhKeys).toEqual(enKeys);

    for (const key of enKeys as MessageKey[]) {
      expect(translations.en[key].trim().length).toBeGreaterThan(0);
      expect(translations.zh[key].trim().length).toBeGreaterThan(0);
    }
  });

  it('interpolates template parameters accurately for both zh and en', () => {
    expect(translate('en', 'kpi.cacheSaved', { amount: '$4.20' })).toBe(
      'Cache saved $4.20'
    );
    expect(translate('zh', 'kpi.cacheSaved', { amount: '¥19.52' })).toBe(
      '缓存已节省 ¥19.52'
    );
    expect(translate('en', 'sessions.subagentsBadge', { count: 8 })).toBe(
      '+8 subagents'
    );
    expect(translate('zh', 'sessions.subagentsBadge', { count: 8 })).toBe(
      '含 8 个子代理'
    );
  });
});
