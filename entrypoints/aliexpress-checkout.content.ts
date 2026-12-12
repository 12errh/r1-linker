import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountAddressFiller } from '../content/aliexpress/checkout-address';
import { mountEarlyBird } from '../content/aliexpress/checkout-earlybird';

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
  main() {
    void mountAddressFiller();
    void mountEarlyBird();
  },
});
