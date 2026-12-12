import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountOrdersHelper } from '../content/aliexpress/orders';

export default defineContentScript({
  matches: [
    'https://*.aliexpress.com/p/order/*',
    'https://*.aliexpress.us/p/order/*',
    'https://*.aliexpress.ru/p/order/*',
    'https://trade.aliexpress.com/orderList.htm*',
    'https://trade.aliexpress.com/order_list.htm*',
    'https://trade.aliexpress.com/orderDetail.htm*',
    'https://trade.aliexpress.com/order_detail.htm*',
    'https://trade.aliexpress.ru/orderList.htm*',
    'https://trade.aliexpress.ru/order_list.htm*',
    'https://trade.aliexpress.ru/order_detail.htm*',
    'https://www.aliexpress.com/account/order/*',
    'https://www.aliexpress.us/account/order/*',
  ],
  runAt: 'document_idle',
  main() {
    mountOrdersHelper();
  },
});
