import type { CheckoutBridgeState } from '../../lib/checkout';

export const CHECKOUT_REQUEST = 'R1_CHECKOUT_REQUEST';
export const CHECKOUT_RESPONSE = 'R1_CHECKOUT_STATE';

function targetOrigin(): string {
  return window.location.origin === 'null' ? '*' : window.location.origin;
}

/** Ask the MAIN-world checkout bridge for a read-only snapshot of the order. */
export function requestCheckoutState(timeout = 2500): Promise<CheckoutBridgeState | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (state: CheckoutBridgeState | null): void => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      resolve(state);
    };
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; kind?: string; state?: CheckoutBridgeState } | null;
      if (!data || data.source !== CHECKOUT_RESPONSE || data.kind !== 'SNAPSHOT') return;
      finish(data.state ?? null);
    };
    window.addEventListener('message', onMessage);
    window.postMessage({ source: CHECKOUT_REQUEST, kind: 'SNAPSHOT' }, targetOrigin());
    window.setTimeout(() => finish(null), timeout);
  });
}
