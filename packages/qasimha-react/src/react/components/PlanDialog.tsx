import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { COPY, dueLabel, planPhrase } from '../../core/i18n';
import type { Language, Plans } from '../../core/types';
import { useQasimhaStyles } from '../styles';
import { QasimhaAmount } from './Amount';

export interface QasimhaPlanDialogProps {
  plans: Plans;
  lang?: Language;
  open: boolean;
  onClose: () => void;
}

/** Plan breakdown in a native modal `<dialog>` (focus trap, Esc and backdrop handled by the browser). */
export function QasimhaPlanDialog({ plans, lang = 'ar', open, onClose }: QasimhaPlanDialogProps): ReactNode {
  useQasimhaStyles();
  const ref = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(0);
  const [shownPlans, setShownPlans] = useState(plans);
  if (shownPlans !== plans) {
    setShownPlans(plans);
    setSelected(0);
  }

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  const copy = COPY[lang];
  const plan = plans.plans[selected] ?? plans.plans[0];
  const close = () => ref.current?.close();
  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === ref.current) close();
  };

  return (
    <dialog
      ref={ref}
      className="qasimha-plan-dialog"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      lang={lang}
      onClose={onClose}
      onClick={onBackdrop}
    >
      <div className="qd-body">
        <header className="qd-head">
          <span className="qd-pill">{copy.wordmark}</span>
          <button type="button" className="qd-close" onClick={close} aria-label={copy.close}>
            ×
          </button>
        </header>
        {plan && (
          <>
            <h2 className="qd-title">
              {copy.dialogTitle.replace('{plan}', planPhrase(lang, plan.instalments, plan.frequency))}
            </h2>
            {plans.merchantName && (
              <p className="qd-muted">{copy.merchantLine.replace('{merchant}', plans.merchantName)}</p>
            )}
            {plans.plans.length > 1 && (
              <div className="qd-tabs" role="tablist">
                {plans.plans.map((option, i) => (
                  <button
                    key={option.instalments}
                    type="button"
                    role="tab"
                    aria-selected={i === selected}
                    className={i === selected ? 'qd-active' : undefined}
                    onClick={() => setSelected(i)}
                  >
                    {option.instalments}
                  </button>
                ))}
              </div>
            )}
            <table className="qd-table">
              <thead>
                <tr>
                  <th>{copy.colNo}</th>
                  <th>{copy.colDue}</th>
                  <th>{copy.colAmount}</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: plan.instalments }, (_, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td>{dueLabel(lang, plan.frequency, index)}</td>
                    <td>
                      <QasimhaAmount
                        amount={
                          index === 0
                            ? plan.firstInstalmentAmount
                            : index === plan.instalments - 1
                              ? plan.lastInstalmentAmount
                              : plan.instalmentAmount
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>{copy.fees}</td>
                  <td>
                    <QasimhaAmount amount={plan.feesIncludingVat} />
                  </td>
                </tr>
                <tr>
                  <td colSpan={2}>{copy.total}</td>
                  <td>
                    <strong>
                      <QasimhaAmount amount={plan.totalPayable} />
                    </strong>
                  </td>
                </tr>
              </tfoot>
            </table>
            <h3 className="qd-sub">{copy.howTitle}</h3>
            <ol className="qd-steps">
              {copy.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="qd-muted qd-small">{copy.compliance}</p>
          </>
        )}
      </div>
    </dialog>
  );
}
