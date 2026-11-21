import { useState, type MouseEvent, type ReactNode } from 'react';
import { COPY, planPhrase, splitAroundMoney } from '../../core/i18n';
import type { Language } from '../../core/types';
import { usePlans } from '../hooks';
import { useQasimhaStyles } from '../styles';
import { QasimhaAmount } from './Amount';
import { QasimhaPlanDialog } from './PlanDialog';

export interface QasimhaPaymentOptionProps {
  amount: number;
  lang?: Language;
  /** The radio group name shared with your other payment methods. */
  name?: string;
  /** Omit to let the row keep its own selection. */
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
}

/**
 * Qasimha row for a checkout's payment-method list. Shows the headline plan for `amount` when the
 * quote is available and stays selectable either way (eligibility is decided on the hosted page).
 */
export function QasimhaPaymentOption({
  amount,
  lang,
  name = 'payment-method',
  selected: selectedProp,
  onSelectedChange,
}: QasimhaPaymentOptionProps): ReactNode {
  useQasimhaStyles();
  const { plans, language } = usePlans(amount, lang);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedState, setSelectedState] = useState(false);
  const selected = selectedProp ?? selectedState;
  const select = () => {
    setSelectedState(true);
    onSelectedChange?.(true);
  };
  const copy = COPY[language];
  const plan = plans?.plans[0];
  const [before, after] = plan
    ? splitAroundMoney(copy.optionSub, planPhrase(language, plan.instalments, plan.frequency))
    : ['', ''];

  const openDialog = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDialogOpen(true);
  };

  return (
    <div className="qasimha-payment-option">
      <label className={selected ? 'qo qo-selected' : 'qo'} dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
        <input type="radio" name={name} checked={selected} onChange={select} />
        <span className="qo-text">
          <span className="qo-title">{copy.optionTitle}</span>
          {plans && plan ? (
            <span className="qo-sub">
              {before}
              <QasimhaAmount amount={plan.instalmentAmount} />
              {after}
              <button type="button" className="qo-link" onClick={openDialog}>
                {copy.learnMore}
              </button>
            </span>
          ) : (
            <span className="qo-sub">{copy.optionUnavailable}</span>
          )}
        </span>
        <span className="qo-pill">{copy.wordmark}</span>
      </label>
      {plans && plan && (
        <QasimhaPlanDialog plans={plans} lang={language} open={dialogOpen} onClose={() => setDialogOpen(false)} />
      )}
    </div>
  );
}
