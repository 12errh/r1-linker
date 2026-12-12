import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountEbayResearch } from '../content/ebay/research';

const MARKETPLACES = ['ebay.com', 'ebay.co.uk', 'ebay.de', 'ebay.fr', 'ebay.it', 'ebay.es', 'ebay.ca', 'ebay.com.au'];

export default defineContentScript({
  matches: MARKETPLACES.map((host) => `https://*.${host}/sh/research*`),
  runAt: 'document_idle',
  main() {
    mountEbayResearch();
  },
});
