import { useState, type ReactNode } from 'react';
import { COPY, planPhrase, splitAroundMoney } from '../../core/i18n';
import type { Language } from '../../core/types';
import { usePlans } from '../hooks';
import { useQasimhaStyles } from '../styles';
import { QasimhaAmount } from './Amount';
import { QasimhaPlanDialog } from './PlanDialog';

export type PromoVariant = 'badge' | 'compact' | 'text';

export interface QasimhaPromoProps {
  amount: number;
  lang?: Language;
  variant?: PromoVariant;
}

/**
 * Instalment summary for product, cart and checkout pages, fed by the plan quote for `amount`.
 * Renders nothing — never a computed fallback — when the key is missing, the amount is out of
 * range or the quote fails.
 */
export function QasimhaPromo({ amount, lang, variant = 'badge' }: QasimhaPromoProps): ReactNode {
  useQasimhaStyles();
  const { plans, language } = usePlans(amount, lang);
  const [dialogOpen, setDialogOpen] = useState(false);
  const plan = plans?.plans[0];
  if (!plans || !plan) return null;
  const copy = COPY[language];
  const [before, after] = splitAroundMoney(copy.summary, planPhrase(language, plan.instalments, plan.frequency));

  return (
    <div className="qasimha-promo">
      <div className={`qp qp-${variant}`} dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
        {variant !== 'text' && <span className="qp-pill">{copy.wordmark}</span>}
        <span className="qp-line">
          {variant === 'compact' ? (
            <>
              {plan.instalments} × <QasimhaAmount amount={plan.instalmentAmount} />
            </>
          ) : (
            <>
              {before}
              <QasimhaAmount amount={plan.instalmentAmount} />
              {after}
            </>
          )}
        </span>
        {variant === 'badge' && plan.shariaCompliant && (
          <span className="qp-sub">
            {copy.interestFree} · {copy.sharia}
          </span>
        )}
        <button type="button" className="qp-link" onClick={() => setDialogOpen(true)}>
          {copy.learnMore}
        </button>
      </div>
      <QasimhaPlanDialog plans={plans} lang={language} open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}
