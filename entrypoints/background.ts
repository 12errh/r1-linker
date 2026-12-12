import { defineBackground } from 'wxt/utils/define-background';

export default defineBackground(() => {
  // The router lives in background/index.ts. Importing it registers the listeners.
  void import('../background/index');
});
