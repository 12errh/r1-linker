import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountPdp } from '../content/aliexpress/pdp';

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
  runAt: 'document_idle',
  main() {
    void mountPdp();
  },
});
