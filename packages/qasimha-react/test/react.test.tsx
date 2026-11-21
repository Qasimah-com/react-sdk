import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHANNEL_NAME,
  QasimhaAmount,
  QasimhaPayButton,
  QasimhaPaymentOption,
  QasimhaPromo,
  QasimhaProvider,
  QasimhaWidget,
  useQasimha,
  useQasimhaReturn,
  type CheckoutResult,
  type QasimhaConfig,
} from '../src';

const origin = window.location.origin;
const merchantUrl = {
  success: `${origin}/checkout/return`,
  failure: `${origin}/checkout/return`,
  cancel: `${origin}/cart`,
};
const plansBody = {
  success: true,
  data: {
    merchantName: 'Store',
    currency: 'SAR',
    minAmount: 100,
    maxAmount: 4000,
    plans: [{ instalments: 4, frequency: 'monthly', instalmentAmount: 300, totalPayable: 1200, shariaCompliant: true }],
  },
};

class Boundary extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    return this.state.error ? <p>boundary: {(this.state.error as Error).message}</p> : this.props.children;
  }
}

function LanguageSwitch() {
  const { language, setLanguage } = useQasimha();
  return (
    <button type="button" onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}>
      lang:{language}
    </button>
  );
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(plansBody), { status: 200 }));
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  document.getElementById('qasimha-widget-script')?.remove();
  delete window.qasimhaWidgetConfig;
});

describe('QasimhaAmount', () => {
  it('renders the riyal symbol before the number in an LTR span', () => {
    const { container } = render(<QasimhaAmount amount={1200} />);
    const root = container.querySelector('.qasimha-amount')!;
    expect(root.getAttribute('dir')).toBe('ltr');
    expect(root.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(root.firstElementChild?.getAttribute('aria-label')).toBe('SAR');
    expect(root.lastElementChild?.textContent).toBe('1,200');
    expect(root.textContent).toBe('1,200');
    expect(document.getElementById('qasimha-react-styles')).not.toBeNull();
  });
});

describe('QasimhaProvider', () => {
  it('shows the fallback until loadConfig resolves', async () => {
    let resolve!: (config: QasimhaConfig) => void;
    const loader = vi.fn(() => new Promise<QasimhaConfig>((r) => (resolve = r)));
    render(
      <QasimhaProvider loadConfig={loader} fallback={<p>loading</p>}>
        <LanguageSwitch />
      </QasimhaProvider>,
    );
    expect(screen.getByText('loading')).toBeTruthy();
    await waitFor(() => expect(loader).toHaveBeenCalled());
    await act(async () => resolve({ language: 'en' }));
    expect(screen.getByRole('button').textContent).toBe('lang:en');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('refuses a secret key: onError receives the error, otherwise the error boundary does', async () => {
    const onError = vi.fn();
    render(
      <QasimhaProvider loadConfig={async () => ({ publicKey: 'sk_test_abc' })} onError={onError} fallback={<p>fallback</p>}>
        <p>store</p>
      </QasimhaProvider>,
    );
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(onError.mock.calls[0]?.[0]).toMatchObject({ code: 'INVALID_CONFIG', field: 'publicKey' });
    expect(screen.queryByText('store')).toBeNull();
    cleanup();

    render(
      <Boundary>
        <QasimhaProvider config={{ publicKey: 'sk_live_abc' }}>
          <p>store</p>
        </QasimhaProvider>
      </Boundary>,
    );
    expect(screen.getByText(/boundary: publicKey must look like/)).toBeTruthy();
  });

  it('loads the widget once and keeps window.qasimhaWidgetConfig in step with the language', async () => {
    render(
      <QasimhaProvider config={{ publicKey: 'pk_test_abc', widget: { scriptUrl: '/api/qasimha/widget.js' } }}>
        <LanguageSwitch />
      </QasimhaProvider>,
    );
    const script = document.getElementById('qasimha-widget-script') as HTMLScriptElement;
    expect(script.getAttribute('src')).toBe('/api/qasimha/widget.js');
    expect(window.qasimhaWidgetConfig).toEqual({
      publicKey: 'pk_test_abc',
      lang: 'ar',
      country: 'SA',
      apiBaseUrl: 'https://api-uat.qasimha.com',
    });
    const refresh = vi.fn(async () => undefined);
    window.QasimhaWidget = { refresh, version: 'test' };
    fireEvent.click(screen.getByRole('button'));
    expect(window.qasimhaWidgetConfig).toMatchObject({ lang: 'en' });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('#qasimha-widget-script')).toHaveLength(1);
    delete window.QasimhaWidget;
  });

  it('on a return URL inside the popup, relays the result to the opener and closes the window', async () => {
    window.history.replaceState(null, '', '/checkout/return?orderId=o-1&status=confirmed');
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined);
    const opener = new BroadcastChannel(CHANNEL_NAME);
    const received: unknown[] = [];
    opener.onmessage = (event) => {
      received.push(event.data.result);
      opener.postMessage({ kind: 'ack', id: event.data.id });
    };
    try {
      render(
        <QasimhaProvider config={{ merchantUrl }}>
          <p>store</p>
        </QasimhaProvider>,
      );
      await waitFor(() => expect(close).toHaveBeenCalled());
      expect(received).toEqual([{ type: 'success', orderId: 'o-1' }]);
    } finally {
      opener.close();
    }
  });
});

describe('useQasimhaReturn', () => {
  it('reads the return URL; null until settled', async () => {
    window.history.replaceState(null, '', '/cart?status=cancelled&orderId=o-3');
    const seen: unknown[] = [];
    function Page() {
      const value = useQasimhaReturn();
      seen.push(value);
      return <p>{value ? value.result?.type : 'reading'}</p>;
    }
    render(
      <QasimhaProvider config={{ merchantUrl }}>
        <Page />
      </QasimhaProvider>,
    );
    expect(seen[0]).toBeNull();
    await screen.findByText('cancelled', undefined, { timeout: 2000 });
  });
});

describe('plan components', () => {
  it('QasimhaPaymentOption shows the headline plan, follows the language and reports selection', async () => {
    const onSelectedChange = vi.fn();
    render(
      <QasimhaProvider config={{ publicKey: 'pk_test_abc', apiBaseUrl: 'http://localhost:4301', language: 'en' }}>
        <LanguageSwitch />
        <QasimhaPaymentOption amount={1200} onSelectedChange={onSelectedChange} />
      </QasimhaProvider>,
    );
    expect(screen.getByText('Split your purchase into easy monthly instalments.')).toBeTruthy();
    await screen.findByText(/4 monthly payments of/);
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(
      'http://localhost:4301/api/v1/widget/plans?amount=1200.00&currency=SAR&lang=en',
    );
    fireEvent.click(screen.getByRole('radio'));
    expect(onSelectedChange).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByText('lang:en'));
    await screen.findByText('ادفع على دفعات مع قسّمها');
    await screen.findByText(/4 دفعات شهرية بقيمة/);
  });

  it('QasimhaPaymentOption keeps its own selection when not controlled', async () => {
    render(
      <QasimhaProvider config={{}}>
        <QasimhaPaymentOption amount={1200} />
      </QasimhaProvider>,
    );
    const radio = screen.getByRole('radio') as HTMLInputElement;
    expect(radio.checked).toBe(false);
    fireEvent.click(radio);
    expect(radio.checked).toBe(true);
    expect(radio.closest('label')?.className).toContain('qo-selected');
  });

  it('QasimhaPromo renders nothing without a publishable key or out of range', async () => {
    const { container } = render(
      <QasimhaProvider config={{}}>
        <QasimhaPromo amount={1200} />
      </QasimhaProvider>,
    );
    await act(async () => undefined);
    expect(container.innerHTML).toBe('');
    cleanup();
    const second = render(
      <QasimhaProvider config={{ publicKey: 'pk_test_abc' }}>
        <QasimhaPromo amount={50} />
      </QasimhaProvider>,
    );
    await act(async () => undefined);
    expect(second.container.innerHTML).toBe('');
  });
});

describe('QasimhaPayButton', () => {
  it('popup: shows the overlay while the window is open; Cancel resolves with cancelled', async () => {
    const popup = {
      closed: false,
      location: { href: 'about:blank', replace: vi.fn() },
      document: document.implementation.createHTMLDocument(''),
      close: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    const results: CheckoutResult[] = [];
    render(
      <QasimhaProvider config={{ language: 'en', merchantUrl }}>
        <QasimhaPayButton
          presentation="popup"
          createSession={async () => ({ paymentUrl: 'https://checkout.example.com/pay/1', orderId: 'o-7' })}
          onResult={(r) => results.push(r)}
        />
      </QasimhaProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Pay with Qasimha/ }));
    expect(window.open).toHaveBeenCalledTimes(1);
    await screen.findByText('Complete your payment in the Qasimha window.');
    await screen.findByRole('button', { name: 'Open it again' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(results).toEqual([{ type: 'cancelled', orderId: 'o-7' }]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('unmounting the provider abandons a running popup checkout and closes its channel', async () => {
    const popup = {
      closed: false,
      location: { href: 'about:blank', replace: vi.fn() },
      document: document.implementation.createHTMLDocument(''),
      close: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    const closeChannel = vi.spyOn(BroadcastChannel.prototype, 'close');
    const startPolling = vi.spyOn(globalThis, 'setInterval');
    const stopPolling = vi.spyOn(globalThis, 'clearInterval');
    const { unmount } = render(
      <QasimhaProvider config={{ language: 'en', merchantUrl }}>
        <QasimhaPayButton
          presentation="popup"
          createSession={async () => ({ paymentUrl: 'https://checkout.example.com/pay/1', orderId: 'o-8' })}
        />
      </QasimhaProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Pay with Qasimha/ }));
    await screen.findByRole('button', { name: 'Open it again' });
    const poller = startPolling.mock.results[startPolling.mock.calls.findIndex((call) => call[1] === 500)]?.value;
    expect(poller).toBeDefined();
    unmount();
    expect(popup.close).toHaveBeenCalled();
    expect(closeChannel).toHaveBeenCalledTimes(1);
    expect(stopPolling).toHaveBeenCalledWith(poller);
  });

  it('passes a createSession failure to onError and re-enables the button', async () => {
    const onError = vi.fn();
    const error = new Error('INVALID_BASKET');
    render(
      <QasimhaProvider config={{}}>
        <QasimhaPayButton createSession={() => Promise.reject(error)} onError={onError} />
      </QasimhaProvider>,
    );
    const button = screen.getByRole('button');
    fireEvent.click(button);
    expect(button.textContent).toContain('جارٍ تحويلك إلى قسّمها…');
    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('QasimhaWidget', () => {
  it('renders <qasimha-widget> with the attributes the widget reads', () => {
    const { container } = render(<QasimhaWidget amount={1200} inlineType={6} className="tile" />);
    const el = container.querySelector('qasimha-widget')!;
    expect(el.getAttribute('type')).toBe('summary');
    expect(el.getAttribute('amount')).toBe('1200.00');
    expect(el.getAttribute('inline-type')).toBe('6');
    expect(el.getAttribute('class')).toBe('tile');
  });
});
