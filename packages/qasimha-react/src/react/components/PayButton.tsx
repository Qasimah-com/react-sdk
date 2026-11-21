import { useState, type ReactNode } from 'react';
import { COPY } from '../../core/i18n';
import type { CheckoutResult, CheckoutSession, Language, Presentation } from '../../core/types';
import { useQasimha, useQasimhaCheckout } from '../hooks';
import { useQasimhaStyles } from '../styles';

export interface QasimhaPayButtonProps {
  /** Calls your backend, which creates the session with the secret key and returns `paymentUrl`. */
  createSession: () => Promise<CheckoutSession>;
  presentation?: Presentation;
  lang?: Language;
  label?: string;
  disabled?: boolean;
  /** Popup mode: the outcome once the window reaches your return URL. */
  onResult?: (result: CheckoutResult) => void;
  /** `createSession` rejected (passed through unchanged) or the session was unusable. */
  onError?: (error: unknown) => void;
}

/**
 * "Pay with Qasimha" button. On click it calls `createSession` (your backend) and presents the
 * hosted checkout. Popup mode reports `onResult`; redirect mode leaves the page.
 */
export function QasimhaPayButton({
  createSession,
  presentation,
  lang,
  label,
  disabled = false,
  onResult,
  onError,
}: QasimhaPayButtonProps): ReactNode {
  useQasimhaStyles();
  const checkout = useQasimhaCheckout();
  const { language: configLanguage } = useQasimha();
  const [busy, setBusy] = useState(false);
  const language = lang ?? configLanguage;
  const copy = COPY[language];
  const { popupState } = checkout;

  // Not async: in popup mode checkout.pay() must open the window inside this click.
  const pay = () => {
    setBusy(true);
    let pending: Promise<CheckoutResult | null>;
    try {
      pending = checkout.pay({ createSession, presentation });
    } catch (error) {
      setBusy(false);
      onError?.(error);
      return;
    }
    pending.then(
      (result) => {
        setBusy(false);
        if (result) onResult?.(result);
      },
      (error: unknown) => {
        setBusy(false);
        onError?.(error);
      },
    );
  };

  return (
    <div className="qasimha-pay-button">
      <button type="button" className="qb" disabled={busy || disabled} onClick={pay} lang={language}>
        <span className="qb-pill">{copy.wordmark}</span>
        <span>{busy && presentation !== 'popup' ? copy.paying : (label ?? copy.payButton)}</span>
      </button>
      {popupState !== 'idle' && (
        <div className="qb-overlay" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language} role="dialog" aria-modal="true">
          <div className="qb-card">
            <span className="qb-pill qb-pill-lg">{copy.wordmark}</span>
            <p>{copy.popupOpen}</p>
            {(popupState === 'lost' || popupState === 'open') && (
              <>
                <p className="qb-muted">{copy.popupLost}</p>
                <button type="button" className="qb-secondary" onClick={checkout.reopen}>
                  {copy.popupReopen}
                </button>
              </>
            )}
            <button type="button" className="qb-text" onClick={checkout.cancel}>
              {copy.popupCancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
