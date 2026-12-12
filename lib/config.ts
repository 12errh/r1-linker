import type { AppConfig, ModuleFlags } from './types';

export const CONFIG_KEY = 'r1.config';

export const DEFAULT_MODULES: ModuleFlags = {
  mediaDownloader: true,
  addressFiller: true,
  orderHelper: true,
  research: true,
  bundleDeal: true,
  earlyBird: false,
  ebayLister: true,
};

export const DEFAULT_CONFIG: AppConfig = {
  schemaVersion: 1,
  bundleDealAutoRedirect: false,
  modules: { ...DEFAULT_MODULES },
};

export function normalizeConfig(raw: Partial<AppConfig> | undefined | null): AppConfig {
  const input = raw ?? {};
  const modules = { ...DEFAULT_MODULES, ...(input.modules ?? {}) };

  return {
    schemaVersion: 1,
    bundleDealAutoRedirect: input.bundleDealAutoRedirect === true,
    modules: {
      mediaDownloader: modules.mediaDownloader !== false,
      addressFiller: modules.addressFiller !== false,
      orderHelper: modules.orderHelper !== false,
      research: modules.research !== false,
      bundleDeal: modules.bundleDeal !== false,
      earlyBird: modules.earlyBird === true,
      ebayLister: modules.ebayLister !== false,
    },
  };
}

/**
 * Merge patch into config without losing nested objects.
 * Every module is independent: there is no gating and no credential coupling.
 */
export function mergeConfig(current: AppConfig, patch: Partial<AppConfig>): AppConfig {
  return normalizeConfig({
    ...current,
    ...patch,
    modules: { ...current.modules, ...(patch.modules ?? {}) },
  });
}
