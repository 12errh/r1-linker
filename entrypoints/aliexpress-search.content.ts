import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountSearchHelper } from '../content/aliexpress/search-helper';

export default defineContentScript({
  matches: [
    'https://*.aliexpress.com/w/*',
    'https://aliexpress.com/w/*',
    'https://*.aliexpress.us/w/*',
    'https://aliexpress.us/w/*',
    'https://*.aliexpress.com/wholesale*',
    'https://*.aliexpress.us/wholesale*',
    'https://*.aliexpress.com/',
    'https://*.aliexpress.us/',
    'https://aliexpress.com/',
    'https://aliexpress.us/',
  ],
  runAt: 'document_idle',
  main() {
    void mountSearchHelper();
  },
});
