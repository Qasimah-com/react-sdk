import { useContext, useInsertionEffect } from 'react';
import { QasimhaContext } from './context';

const STYLE_ID = 'qasimha-react-styles';

const P = 'var(--qasimha-primary, #0f6e56)';
const ON_P = 'var(--qasimha-on-primary, #fff)';
const MUTED = 'var(--qasimha-muted, #6b7280)';
const BORDER = 'var(--qasimha-border, #d1d5db)';

export const STYLES = `
.qasimha-amount { display: inline-flex; align-items: baseline; gap: 0.15em; white-space: nowrap; direction: ltr; unicode-bidi: isolate; }
.qasimha-amount .qasimha-riyal { height: 0.82em; width: auto; flex: none; align-self: center; }

.qasimha-pay-button { display: block; }
.qasimha-pay-button .qb { width: 100%; display: inline-flex; justify-content: center; align-items: center; gap: 10px; padding: 12px 18px; border: none; border-radius: var(--qasimha-radius, 10px); background: ${P}; color: ${ON_P}; font: inherit; font-weight: 600; cursor: pointer; }
.qasimha-pay-button .qb:disabled { opacity: 0.6; cursor: progress; }
.qasimha-pay-button .qb-pill { background: ${ON_P}; color: ${P}; border-radius: 999px; padding: 1px 9px; font-weight: 700; font-size: 0.85em; }
.qasimha-pay-button .qb-overlay { position: fixed; inset: 0; background: rgb(15 23 42 / 0.6); display: flex; align-items: center; justify-content: center; z-index: 2147483000; }
.qasimha-pay-button .qb-card { background: var(--qasimha-bg, #fff); color: var(--qasimha-text, #1f2937); border-radius: 14px; padding: 24px; width: min(360px, calc(100vw - 32px)); text-align: center; display: flex; flex-direction: column; gap: 10px; align-items: center; }
.qasimha-pay-button .qb-pill-lg { background: ${P}; color: ${ON_P}; font-size: 1em; padding: 4px 14px; }
.qasimha-pay-button .qb-muted { color: ${MUTED}; font-size: 0.9em; margin: 0; }
.qasimha-pay-button .qb-secondary { border: 1px solid ${P}; color: ${P}; background: none; border-radius: 8px; padding: 8px 14px; font: inherit; cursor: pointer; }
.qasimha-pay-button .qb-text { border: none; background: none; color: ${MUTED}; text-decoration: underline; font: inherit; cursor: pointer; }

.qasimha-payment-option { display: block; }
.qasimha-payment-option .qo { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid ${BORDER}; border-radius: var(--qasimha-radius, 10px); cursor: pointer; background: var(--qasimha-surface, transparent); }
.qasimha-payment-option .qo-selected { border-color: ${P}; box-shadow: 0 0 0 1px ${P}; }
.qasimha-payment-option .qo input { accent-color: ${P}; margin: 0; }
.qasimha-payment-option .qo-text { display: flex; flex-direction: column; gap: 2px; flex: 1; }
.qasimha-payment-option .qo-title { font-weight: 600; }
.qasimha-payment-option .qo-sub { display: inline-flex; flex-wrap: wrap; gap: 0.25em; align-items: baseline; font-size: 0.9em; color: ${MUTED}; }
.qasimha-payment-option .qo-pill { background: ${P}; color: ${ON_P}; border-radius: 999px; padding: 2px 10px; font-weight: 700; font-size: 0.8em; }
.qasimha-payment-option .qo-link { border: none; background: none; padding: 0; font: inherit; color: ${P}; text-decoration: underline; cursor: pointer; }

.qasimha-promo { display: block; font-size: var(--qasimha-font-size, inherit); }
.qasimha-promo .qp { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; color: var(--qasimha-text, inherit); }
.qasimha-promo .qp-badge { border: 1px solid ${BORDER}; border-radius: var(--qasimha-radius, 10px); padding: 10px 12px; background: var(--qasimha-surface, transparent); }
.qasimha-promo .qp-pill { background: ${P}; color: ${ON_P}; border-radius: 999px; padding: 1px 10px; font-weight: 700; font-size: 0.85em; }
.qasimha-promo .qp-line { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 0.25em; }
.qasimha-promo .qp-sub { flex-basis: 100%; font-size: 0.85em; color: ${MUTED}; }
.qasimha-promo .qp-badge .qp-sub { order: 3; }
.qasimha-promo .qp-link { border: none; background: none; padding: 0; font: inherit; color: ${P}; text-decoration: underline; cursor: pointer; }

dialog.qasimha-plan-dialog { border: none; border-radius: var(--qasimha-radius, 12px); padding: 0; width: min(440px, calc(100vw - 32px)); max-height: calc(100vh - 48px); color: var(--qasimha-text, #1f2937); background: var(--qasimha-bg, #fff); box-shadow: 0 20px 50px rgb(0 0 0 / 0.25); font: inherit; }
dialog.qasimha-plan-dialog::backdrop { background: rgb(15 23 42 / 0.5); }
.qasimha-plan-dialog .qd-body { padding: 20px; }
.qasimha-plan-dialog .qd-head { display: flex; justify-content: space-between; align-items: center; }
.qasimha-plan-dialog .qd-pill { background: ${P}; color: ${ON_P}; border-radius: 999px; padding: 2px 10px; font-weight: 700; font-size: 0.85em; }
.qasimha-plan-dialog .qd-close { border: none; background: none; font-size: 1.6em; line-height: 1; cursor: pointer; color: inherit; }
.qasimha-plan-dialog .qd-title { font-size: 1.2em; margin: 14px 0 4px; }
.qasimha-plan-dialog .qd-sub { font-size: 1em; margin: 18px 0 6px; }
.qasimha-plan-dialog .qd-muted { color: ${MUTED}; margin: 0; }
.qasimha-plan-dialog .qd-small { font-size: 0.8em; margin-top: 12px; }
.qasimha-plan-dialog .qd-tabs { display: flex; gap: 6px; margin: 12px 0; }
.qasimha-plan-dialog .qd-tabs button { border: 1px solid ${BORDER}; background: none; border-radius: 8px; padding: 4px 12px; cursor: pointer; font: inherit; color: inherit; }
.qasimha-plan-dialog .qd-tabs .qd-active { background: ${P}; border-color: ${P}; color: ${ON_P}; }
.qasimha-plan-dialog .qd-table { width: 100%; border-collapse: collapse; margin-top: 8px; }
.qasimha-plan-dialog .qd-table th, .qasimha-plan-dialog .qd-table td { padding: 6px 4px; text-align: start; border-bottom: 1px solid var(--qasimha-border, #e5e7eb); }
.qasimha-plan-dialog .qd-table th { font-weight: 600; color: ${MUTED}; font-size: 0.85em; }
.qasimha-plan-dialog .qd-table td:last-child, .qasimha-plan-dialog .qd-table th:last-child { text-align: end; }
.qasimha-plan-dialog .qd-steps { padding-inline-start: 20px; margin: 0; }
.qasimha-plan-dialog .qd-steps li { margin: 4px 0; }
`;

/** Adds the components' stylesheet to `<head>` once; class names are prefixed, nothing global is styled. */
export function useQasimhaStyles(): void {
  const nonce = useContext(QasimhaContext)?.nonce;
  useInsertionEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    if (nonce) style.nonce = nonce;
    style.textContent = STYLES;
    document.head.appendChild(style);
  }, [nonce]);
}
