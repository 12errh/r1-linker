import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountEbayOrders } from '../content/ebay/orders';

const MARKETPLACES = ['ebay.com', 'ebay.co.uk', 'ebay.de', 'ebay.fr', 'ebay.it', 'ebay.es', 'ebay.ca', 'ebay.com.au'];

export default defineContentScript({
  matches: MARKETPLACES.flatMap((host) => [
    `https://*.${host}/mesh/ord/details*`,
    `https://*.${host}/sh/ord*`,
  ]),
  runAt: 'document_idle',
  main() {
    mountEbayOrders();
  },
});
