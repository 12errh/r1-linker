import { defineContentScript } from 'wxt/utils/define-content-script';
import '../content/aliexpress/checkout-bridge.main';

export default defineContentScript({
  matches: [
    'https://*.aliexpress.com/p/trade/confirm.html*',
    'https://aliexpress.com/p/trade/confirm.html*',
    'https://*.aliexpress.us/p/trade/confirm.html*',
    'https://aliexpress.us/p/trade/confirm.html*',
    'https://*.aliexpress.ru/p/trade/confirm.html*',
    'https://m.aliexpress.com/p/trade/confirm.html*',
    'https://m.aliexpress.us/p/trade/confirm.html*',
  ],
  runAt: 'document_idle',
  world: 'MAIN',
  main() {
    // The imported bridge installs itself in the page's JavaScript world.
  },
});
