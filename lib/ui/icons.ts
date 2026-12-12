export type IconName =
  | 'spark'
  | 'link'
  | 'image'
  | 'list'
  | 'bolt'
  | 'copy'
  | 'download'
  | 'settings'
  | 'close'
  | 'chevron'
  | 'check'
  | 'cart'
  | 'external'
  | 'shield'
  | 'search'
  | 'wand'
  | 'key'
  | 'info'
  | 'lock'
  | 'refresh';

const PATHS: Record<IconName, string> = {
  spark:
    'M12 2.5l1.7 5.1 5.1 1.7-5.1 1.7L12 16.1l-1.7-5.1L5.2 9.3l5.1-1.7L12 2.5zm6.4 11.1l.8 2.3 2.3.8-2.3.8-.8 2.3-.8-2.3-2.3-.8 2.3-.8.8-2.3z',
  link:
    'M10.6 13.4a4 4 0 005.7 0l2.8-2.8a4 4 0 00-5.7-5.7l-1.6 1.6M13.4 10.6a4 4 0 00-5.7 0l-2.8 2.8a4 4 0 005.7 5.7l1.6-1.6',
  image:
    'M4 5.5h16v13H4zM4 15l4.5-4.5L14 16M15.5 9.2a1.3 1.3 0 100-2.6 1.3 1.3 0 000 2.6z',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  bolt: 'M13 2L4.5 13.5H11L9.5 22 19 9.5h-6L13 2z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  download: 'M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 20h16',
  settings:
    'M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM19.4 15a1.7 1.7 0 00.34 1.87l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 00-1.87-.34 1.7 1.7 0 00-1.03 1.56V21h-4v-.08A1.7 1.7 0 009 19.36a1.7 1.7 0 00-1.87.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 004.64 15a1.7 1.7 0 00-1.56-1.03H3v-4h.08A1.7 1.7 0 004.64 9a1.7 1.7 0 00-.34-1.87l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 009 4.64a1.7 1.7 0 001.03-1.56V3h4v.08A1.7 1.7 0 0015.06 4.64a1.7 1.7 0 001.87-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0019.36 9a1.7 1.7 0 001.56 1.03H21v4h-.08A1.7 1.7 0 0019.4 15z',
  close: 'M6 6l12 12M18 6L6 18',
  chevron: 'M9 6l6 6-6 6',
  check: 'M4 12.5l5 5L20 6.5',
  cart: 'M3 4h2l2.4 11.2a2 2 0 002 1.6h7.8a2 2 0 002-1.6L21 8H6M9.5 21a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z',
  external: 'M14 4h6v6M20 4l-9 9M19 13v6H5V5h6',
  shield: 'M12 3l7 3v5.5c0 4.4-3 8.3-7 9.5-4-1.2-7-5.1-7-9.5V6l7-3z',
  search: 'M10.8 18.1a7.3 7.3 0 100-14.6 7.3 7.3 0 000 14.6zM16.2 16.2L21 21',
  wand: 'M15 4V2M15 10V8M11.5 5.5H9.5M20.5 5.5h-2M17.8 8.2l1.4 1.4M17.8 2.8l1.4-1.4M3 21l8-8M11 4L2 13l2 2L13 6',
  key: 'M14.5 9.5a4.5 4.5 0 11-4.1 6.3L4 22H2v-2l6.2-6.4A4.5 4.5 0 0114.5 9.5zM17 4a3 3 0 013 3',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 10.5V17M12 7.2h.01',
  lock: 'M6 10V8a6 6 0 1112 0v2M5 10h14v11H5zM12 14.5v3',
  refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
};

const STROKE_ICONS = new Set<IconName>([
  'image',
  'list',
  'link',
  'copy',
  'download',
  'settings',
  'close',
  'chevron',
  'check',
  'cart',
  'external',
  'shield',
  'search',
  'wand',
  'key',
  'info',
  'lock',
  'refresh',
]);

export function icon(name: IconName, extra = ''): string {
  const path = PATHS[name] ?? PATHS.spark;
  const stroke = STROKE_ICONS.has(name);
  return `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${
    stroke
      ? `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<path d="${path}" fill="currentColor"/>`
  }</svg>`;
}
