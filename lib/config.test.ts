import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, mergeConfig, normalizeConfig } from './config';

describe('config', () => {
  it('returns defaults for missing storage', () => {
    expect(normalizeConfig(undefined)).toEqual(DEFAULT_CONFIG);
  });

  it('keeps every module independent', () => {
    const config = normalizeConfig({
      modules: { ...DEFAULT_CONFIG.modules, ebayLister: false, earlyBird: true },
    });
    expect(config.modules.ebayLister).toBe(false);
    expect(config.modules.earlyBird).toBe(true);
    expect(config.modules.mediaDownloader).toBe(true);
  });

  it('ignores legacy credential and redirect fields', () => {
    const config = normalizeConfig({
      credentials: { appKey: 'old', appSecret: 'old' },
      autoRedirect: true,
    } as never);
    expect(config).toEqual(DEFAULT_CONFIG);
    expect('credentials' in config).toBe(false);
    expect('autoRedirect' in config).toBe(false);
  });

  it('merges nested patches safely', () => {
    const current = normalizeConfig({ modules: { ...DEFAULT_CONFIG.modules, earlyBird: true } });
    const next = mergeConfig(current, { modules: { ...current.modules, research: false } });
    expect(next.modules.earlyBird).toBe(true);
    expect(next.modules.research).toBe(false);
    expect(next.modules.mediaDownloader).toBe(true);
  });

  it('normalizes the bundle auto-open flag', () => {
    expect(normalizeConfig({ bundleDealAutoRedirect: true }).bundleDealAutoRedirect).toBe(true);
    expect(normalizeConfig({ bundleDealAutoRedirect: 'yes' } as never).bundleDealAutoRedirect).toBe(false);
  });
});
