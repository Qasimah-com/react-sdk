import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { QasimhaCheckout } from '../core/checkout';
import { QasimhaConfigStore } from '../core/config';
import { QasimhaPlans } from '../core/plans';
import type { QasimhaConfig } from '../core/types';
import { QasimhaWidgetLoader } from '../core/widget';
import { QasimhaContext, type QasimhaRuntime } from './context';

export type QasimhaConfigLoader = () => QasimhaConfig | Promise<QasimhaConfig>;

export type QasimhaProviderProps = {
  children?: ReactNode;
  /** Rendered until `loadConfig` resolves. */
  fallback?: ReactNode;
  /** Called when `loadConfig` rejects or returns an invalid configuration; without it the error is thrown to the nearest error boundary. */
  onError?: (error: unknown) => void;
  /** CSP nonce for the component stylesheet the SDK adds to `<head>`. */
  nonce?: string;
} & (
  | { config: QasimhaConfig; loadConfig?: never }
  | { loadConfig: QasimhaConfigLoader; config?: never }
);

interface Started {
  runtime: QasimhaRuntime;
  widget: QasimhaWidgetLoader;
  error: unknown;
}

function start(config: QasimhaConfig | undefined, nonce: string | undefined): Started {
  const store = new QasimhaConfigStore();
  const checkout = new QasimhaCheckout(store);
  const plans = new QasimhaPlans(store.get);
  const widget = new QasimhaWidgetLoader(store);
  let error: unknown = null;
  if (config !== undefined) {
    try {
      store.set(config);
    } catch (e) {
      error = e;
    }
  }
  return { runtime: { store, checkout, plans, nonce }, widget, error };
}

/**
 * Registers the SDK. Pass the configuration directly, or a loader — typically a call to your own
 * backend, which owns the keys and the return URLs:
 *
 *   <QasimhaProvider loadConfig={() => fetch('/api/qasimha/config').then((r) => r.json())} fallback={<Spinner />}>
 *
 * The configuration is read once, when the provider mounts; change the language or key afterwards
 * with `useQasimha().update()`. With a `widget` entry the on-site messaging widget is loaded and kept
 * configured, so `<QasimhaWidget>` works anywhere below.
 *
 * When the app starts on one of the configured `merchantUrl` pages inside the checkout popup, the
 * outcome is handed to the opening tab and the popup closes, whichever route that URL maps to.
 */
export function QasimhaProvider(props: QasimhaProviderProps): ReactNode {
  const { children, fallback = null, onError, nonce } = props;
  const [started] = useState(() => start(props.config, nonce));
  const [error, setError] = useState<unknown>(started.error);
  const loading = useRef(false);
  const { store, checkout } = started.runtime;
  const ready = useSyncExternalStore(store.subscribe, () => store.ready, () => store.ready);

  useEffect(() => {
    if (error !== null) return;
    const relayReturn = () => {
      const config = store.get();
      if (config?.widget) started.widget.start();
      const href = typeof window === 'undefined' ? undefined : window.location.href;
      if (href && config?.merchantUrl && checkout.parseReturn(href)) void checkout.handleReturn(href);
    };
    if (store.ready) {
      relayReturn();
      return;
    }
    const loader = props.loadConfig;
    if (!loader || loading.current) return;
    loading.current = true;
    Promise.resolve()
      .then(loader)
      .then((value) => {
        store.set(value);
        relayReturn();
      })
      .catch((e: unknown) => setError(e ?? new Error('loadConfig failed')));
    // The configuration is read once per mount, like an app initializer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  useEffect(
    () => () => {
      started.widget.stop();
      started.runtime.checkout.cancel();
    },
    [started],
  );

  useEffect(() => {
    if (error !== null && onError) onError(error);
  }, [error, onError]);

  if (error !== null) {
    if (onError) return fallback;
    throw error;
  }
  return <QasimhaContext.Provider value={started.runtime}>{ready ? children : fallback}</QasimhaContext.Provider>;
}
