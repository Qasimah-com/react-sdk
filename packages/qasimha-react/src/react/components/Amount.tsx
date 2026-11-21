import type { ReactNode } from 'react';
import { RIYAL_PATHS, RIYAL_VIEWBOX, formatAmount } from '../../core/money';
import { useQasimhaStyles } from '../styles';

export interface QasimhaAmountProps {
  amount: number;
  className?: string;
}

/** The riyal symbol, always to the left of the number, isolated as LTR so RTL pages keep the order. */
export function QasimhaAmount({ amount, className }: QasimhaAmountProps): ReactNode {
  useQasimhaStyles();
  return (
    <span dir="ltr" className={className ? `qasimha-amount ${className}` : 'qasimha-amount'}>
      <svg className="qasimha-riyal" viewBox={RIYAL_VIEWBOX} role="img" aria-label="SAR" focusable="false">
        {RIYAL_PATHS.map((d) => (
          <path key={d} d={d} fill="currentColor" />
        ))}
      </svg>
      <span className="qasimha-num">{formatAmount(amount)}</span>
    </span>
  );
}
