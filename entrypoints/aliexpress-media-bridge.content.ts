import { defineContentScript } from 'wxt/utils/define-content-script';
import '../content/aliexpress/media-bridge.main';

export default defineContentScript({
  matches: [
    'https://*.aliexpress.com/item/*',
    'https://aliexpress.com/item/*',
    'https://*.aliexpress.us/item/*',
    'https://aliexpress.us/item/*',
    'https://*.aliexpress.ru/item/*',
    'https://*.aliexpress.com/i/*',
    'https://aliexpress.com/i/*',
    'https://*.aliexpress.us/i/*',
    'https://aliexpress.us/i/*',
    'https://*.aliexpress.ru/i/*',
  ],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    // The imported bridge installs itself in the page's JavaScript world.
  },
});
