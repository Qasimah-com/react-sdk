import { createElement, version, type CSSProperties, type ReactNode } from 'react';
import type { Language } from '../../core/types';

export type QasimhaWidgetType = 'summary' | 'card-snippet' | 'faq';

export interface QasimhaWidgetProps {
  type?: QasimhaWidgetType;
  /** Required for `summary`. A number is sent with two decimals. */
  amount?: number | string;
  /** `0`–`6`; see the widget README. Default `2`. */
  inlineType?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Per-element override of the configured language. */
  lang?: Language;
  /** `card-snippet` copy overrides. */
  title?: string;
  subTitle?: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

// React 18 passes props of custom elements through as attributes verbatim; 19 maps className.
const CLASS_PROP = Number(version.split('.')[0]) >= 19 ? 'className' : 'class';

function amountAttribute(amount: number | string | undefined): string | undefined {
  if (amount === undefined) return undefined;
  return typeof amount === 'number' ? (Number.isFinite(amount) ? amount.toFixed(2) : undefined) : amount;
}

/**
 * The Qasimha on-site messaging widget, `<qasimha-widget>`, with typed attributes. The element is
 * defined by the widget bundle that `QasimhaProvider` loads when the configuration has a `widget`
 * entry; attribute changes re-render it.
 */
export function QasimhaWidget({
  type = 'summary',
  amount,
  inlineType,
  lang,
  title,
  subTitle,
  className,
  style,
  children,
}: QasimhaWidgetProps): ReactNode {
  return createElement(
    'qasimha-widget',
    {
      type,
      amount: amountAttribute(amount),
      'inline-type': inlineType === undefined ? undefined : String(inlineType),
      lang,
      title,
      'sub-title': subTitle,
      [CLASS_PROP]: className,
      style,
    },
    children,
  );
}
