// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  QasimhaAmount,
  QasimhaPayButton,
  QasimhaPaymentOption,
  QasimhaPlanDialog,
  QasimhaPromo,
  QasimhaProvider,
  QasimhaWidget,
  usePlans,
  useQasimhaReturn,
  type Plans,
} from '../src';

const merchantUrl = {
  success: 'https://shop.example/checkout/return',
  failure: 'https://shop.example/checkout/return',
  cancel: 'https://shop.example/cart',
};
const plans: Plans = {
  merchantName: 'Store',
  currency: 'SAR',
  minAmount: 100,
  maxAmount: 4000,
  plans: [
    {
      instalments: 4,
      frequency: 'monthly',
      instalmentAmount: 300,
      firstInstalmentAmount: 300,
      lastInstalmentAmount: 300,
      feesIncludingVat: 0,
      totalPayable: 1200,
      shariaCompliant: true,
    },
  ],
};

function ReturnState() {
  const value = useQasimhaReturn('https://shop.example/checkout/return?orderId=o-1&status=confirmed');
  const quote = usePlans(1200);
  return <i>{`${value ? 'settled' : 'settling'}:${quote.loading ? 'loading' : 'done'}`}</i>;
}

describe('server rendering', () => {
  it('renders every component without a window', () => {
    expect(typeof window).toBe('undefined');
    const html = renderToString(
      <QasimhaProvider config={{ publicKey: 'pk_test_abc', merchantUrl, widget: { scriptUrl: '/widget.js' } }}>
        <QasimhaAmount amount={1200.5} />
        <QasimhaPromo amount={1200} />
        <QasimhaPaymentOption amount={1200} />
        <QasimhaPayButton createSession={async () => ({ paymentUrl: 'https://checkout.example.com/pay/1' })} />
        <QasimhaPlanDialog plans={plans} open={false} onClose={() => undefined} />
        <QasimhaWidget amount={1200} className="badge" />
        <ReturnState />
      </QasimhaProvider>,
    );
    expect(html).toContain('<span dir="ltr" class="qasimha-amount"><svg');
    expect(html).toContain('1,200.50');
    expect(html).toContain('<qasimha-widget type="summary" amount="1200.00" class="badge">');
    expect(html).toContain('settling:loading');
  });

  it('renders the fallback while the configuration loads', () => {
    const html = renderToString(
      <QasimhaProvider loadConfig={async () => ({})} fallback={<p>loading</p>}>
        <p>store</p>
      </QasimhaProvider>,
    );
    expect(html).toBe('<p>loading</p>');
  });
});
