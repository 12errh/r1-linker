import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountBundleHelper } from '../content/aliexpress/bundle';

const HOSTS = [
  'https://*.aliexpress.com',
  'https://aliexpress.com',
  'https://*.aliexpress.us',
  'https://aliexpress.us',
  'https://*.aliexpress.ru',
];

const PATHS = [
  '/ssr/*',
  '/gcp/*',
  '/p/bundle-deals/*',
  '/p/dollar-express/*',
  '/w/*',
  '/wholesale*',
  '/item/*',
  '/i/*',
  '/category/*',
  '/store/*',
  '/',
];

export default defineContentScript({
  matches: HOSTS.flatMap((host) => PATHS.map((path) => `${host}${path}`)),
  runAt: 'document_idle',
  main() {
    mountBundleHelper();
  },
});
