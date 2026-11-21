import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { PopupState, QasimhaReturn } from '../core/checkout';
import type {
  CheckoutResult,
  Language,
  MerchantUrl,
  PayOptions,
  Plans,
  QasimhaConfig,
  ResolvedConfig,
} from '../core/types';
import { useRuntime } from './context';

export interface UseQasimha {
  /** The resolved configuration. */
  config: ResolvedConfig | null;
  language: Language;
  setLanguage: (language: Language) => void;
  /** Patches the configuration, validated like the initial one (throws `QasimhaCheckoutError`). */
  update: (patch: Partial<QasimhaConfig>) => void;
}

export function useQasimha(): UseQasimha {
  const { store } = useRuntime();
  const config = useSyncExternalStore(store.subscribe, store.get, store.get);
  const update = useCallback((patch: Partial<QasimhaConfig>) => store.update(patch), [store]);
  const setLanguage = useCallback((language: Language) => store.update({ language }), [store]);
  return { config, language: config?.language ?? 'ar', setLanguage, update };
}

export interface UseQasimhaCheckout {
  /**
   * Creates the session through your backend and presents the checkout. Call it from a click
   * handler: in popup mode the window is opened before `createSession` runs so that popup blockers
   * allow it. Resolves with the outcome in popup mode; in redirect mode the page navigates away.
   */
  pay: (options: PayOptions) => Promise<CheckoutResult | null>;
  /** Sends the browser to the hosted checkout. */
  redirect: (paymentUrl: string) => void;
  /** Reopens the checkout window when the shopper closed or lost it. */
  reopen: () => void;
  /** Abandons a running popup checkout; `pay()` resolves with `cancelled`. */
  cancel: () => void;
  /** Reads a return URL (default: the current one) without side effects. */
  parseReturn: (url?: string, merchantUrl?: MerchantUrl) => CheckoutResult | null;
  /**
   * Reads the outcome from a return URL (default: the current one); inside the checkout popup,
   * hands it to the opening tab and closes the window. Repeated calls for one URL share one answer.
   */
  handleReturn: (url?: string, merchantUrl?: MerchantUrl) => Promise<QasimhaReturn>;
  /** `open` while a popup checkout runs; `lost` when the window can no longer be observed. */
  popupState: PopupState;
}

export function useQasimhaCheckout(): UseQasimhaCheckout {
  const { checkout } = useRuntime();
  const popupState = useSyncExternalStore(checkout.subscribe, checkout.popupState, checkout.popupState);
  const actions = useMemo(
    () => ({
      pay: (options: PayOptions) => checkout.pay(options),
      redirect: (paymentUrl: string) => checkout.redirect(paymentUrl),
      reopen: () => checkout.reopen(),
      cancel: () => checkout.cancel(),
      parseReturn: (url?: string, merchantUrl?: MerchantUrl) => checkout.parseReturn(url, merchantUrl),
      handleReturn: (url?: string, merchantUrl?: MerchantUrl) =>
        checkout.handleReturn(url, merchantUrl),
    }),
    [checkout],
  );
  return { ...actions, popupState };
}

/**
 * For your return page. Reads the outcome from `url` (default: the current URL) and, when this page
 * is the checkout popup, hands it to the opening tab. `null` until that is settled (at most ~0.4 s).
 */
export function useQasimhaReturn(url?: string): QasimhaReturn | null {
  const { checkout } = useRuntime();
  const href = url ?? (typeof window === 'undefined' ? '' : window.location.href);
  const [state, setState] = useState<{ href: string; value: QasimhaReturn } | null>(null);
  useEffect(() => {
    if (!href) return;
    let active = true;
    void checkout.handleReturn(href).then((value) => {
      if (active) setState({ href, value });
    });
    return () => {
      active = false;
    };
  }, [checkout, href]);
  return state && state.href === href ? state.value : null;
}

export interface UsePlans {
  /** The quote, or `null` while loading, without a publishable key, out of range or on any failure. */
  plans: Plans | null;
  loading: boolean;
  language: Language;
}

/** Plan quotes for `amount` with the publishable key; reloads when the amount or language changes. */
export function usePlans(amount: number, lang?: Language): UsePlans {
  const { plans: client, store } = useRuntime();
  const config = useSyncExternalStore(store.subscribe, store.get, store.get);
  const language = lang ?? config?.language ?? 'ar';
  const key = config ? [config.apiBaseUrl, config.publicKey ?? '', amount, language].join('|') : null;
  const [state, setState] = useState<{ key: string; plans: Plans | null } | null>(null);
  useEffect(() => {
    if (key === null) return;
    let active = true;
    void client.getPlans(amount, language).then((plans) => {
      if (active) setState({ key, plans });
    });
    return () => {
      active = false;
    };
  }, [client, key, amount, language]);
  const settled = state !== null && state.key === key;
  return { plans: settled ? state.plans : null, loading: !settled, language };
}
