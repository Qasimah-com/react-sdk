import { createContext, useContext } from 'react';
import type { QasimhaCheckout } from '../core/checkout';
import type { QasimhaConfigStore } from '../core/config';
import { QasimhaCheckoutError } from '../core/errors';
import type { QasimhaPlans } from '../core/plans';

export interface QasimhaRuntime {
  store: QasimhaConfigStore;
  checkout: QasimhaCheckout;
  plans: QasimhaPlans;
  nonce?: string;
}

export const QasimhaContext = createContext<QasimhaRuntime | null>(null);

export function useRuntime(): QasimhaRuntime {
  const runtime = useContext(QasimhaContext);
  if (!runtime) throw new QasimhaCheckoutError('NOT_CONFIGURED', 'wrap your app in <QasimhaProvider>');
  return runtime;
}
