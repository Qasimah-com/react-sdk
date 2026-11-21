import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHANNEL_NAME, POPUP_NAME, QasimhaCheckout } from '../src/core/checkout';
import { QasimhaConfigStore } from '../src/core/config';
import type { CheckoutResult } from '../src/core/types';

const merchantUrl = {
  success: 'https://shop.example/checkout/return',
  failure: 'https://shop.example/checkout/return',
  cancel: 'https://shop.example/cart',
};
const paymentUrl = 'https://checkout.example.com/pay/o-1';

function fakePopup() {
  const popup = {
    closed: false,
    location: {
      href: 'about:blank',
      replace: vi.fn((url: string) => {
        popup.location.href = url;
      }),
    },
    document: document.implementation.createHTMLDocument(''),
    close: vi.fn(() => {
      popup.closed = true;
    }),
  };
  return popup;
}

function setup(href = 'https://shop.example/checkout', open: (...args: unknown[]) => unknown = () => fakePopup()) {
  const store = new QasimhaConfigStore();
  store.set({ language: 'en', merchantUrl });
  const host = {
    screenX: 0,
    screenY: 0,
    outerWidth: 1200,
    outerHeight: 900,
    open: vi.fn(open),
    close: vi.fn(),
    location: { href, assign: vi.fn() },
  };
  const checkout = new QasimhaCheckout(store, () => host as unknown as Window);
  return { store, host, checkout };
}

const channels: BroadcastChannel[] = [];
function channel(): BroadcastChannel {
  const c = new BroadcastChannel(CHANNEL_NAME);
  channels.push(c);
  return c;
}

afterEach(() => {
  for (const c of channels.splice(0)) c.close();
});

describe('QasimhaCheckout', () => {
  it('redirect: creates the session, then navigates to the hosted checkout', async () => {
    const { host, checkout } = setup();
    const result = await checkout.pay({ createSession: async () => ({ paymentUrl }) });
    expect(result).toBeNull();
    expect(host.location.assign).toHaveBeenCalledWith(paymentUrl);
    expect(host.open).not.toHaveBeenCalled();
  });

  it('refuses a createSession that is not a function and a paymentUrl that is not https', async () => {
    const { checkout } = setup();
    await expect(checkout.pay({} as never)).rejects.toMatchObject({ code: 'INVALID_OPTIONS' });
    await expect(checkout.pay({ createSession: async () => ({ paymentUrl: 'http://evil.example/pay' }) })).rejects.toMatchObject({
      code: 'INVALID_OPTIONS',
      field: 'paymentUrl',
    });
  });

  it('popup: falls back to redirect when the browser blocks the window', async () => {
    const { host, checkout } = setup(undefined, () => null);
    const result = await checkout.pay({ createSession: async () => ({ paymentUrl }), presentation: 'popup' });
    expect(result).toBeNull();
    expect(host.location.assign).toHaveBeenCalledWith(paymentUrl);
  });

  it('popup: opens the window before createSession, then resolves with the relayed result', async () => {
    const popup = fakePopup();
    const { host, checkout } = setup(undefined, () => popup);
    const order: string[] = [];
    host.open.mockImplementation(() => {
      order.push('open');
      return popup;
    });
    const pending = checkout.pay({
      presentation: 'popup',
      createSession: async () => {
        order.push('createSession');
        return { paymentUrl, orderId: 'o-1' };
      },
    });
    expect(order).toEqual(['open', 'createSession']);
    expect(host.open.mock.calls[0]?.[1]).toBe(POPUP_NAME);
    expect(popup.document.title).toBe('Qasimha');
    expect(checkout.popupState()).toBe('opening');
    await vi.waitFor(() => expect(popup.location.replace).toHaveBeenCalledWith(paymentUrl));
    expect(checkout.popupState()).toBe('open');

    const returnPage = channel();
    const acks: unknown[] = [];
    returnPage.onmessage = (event) => acks.push(event.data);
    returnPage.postMessage({ kind: 'result', id: 'other', result: { type: 'success', orderId: 'o-2' } });
    returnPage.postMessage({ kind: 'result', id: 'r1', result: { type: 'success', orderId: 'o-1' } });

    await expect(pending).resolves.toEqual({ type: 'success', orderId: 'o-1' });
    expect(checkout.popupState()).toBe('idle');
    await vi.waitFor(() => expect(acks).toEqual([{ kind: 'ack', id: 'r1' }]));
  });

  it('popup: refuses a second checkout while one is open; cancel resolves with cancelled', async () => {
    const popup = fakePopup();
    const { checkout } = setup(undefined, () => popup);
    const states: string[] = [];
    checkout.subscribe(() => states.push(checkout.popupState()));
    const pending = checkout.pay({ presentation: 'popup', createSession: async () => ({ paymentUrl, orderId: 'o-1' }) });
    await expect(
      checkout.pay({ presentation: 'popup', createSession: async () => ({ paymentUrl }) }),
    ).rejects.toMatchObject({ code: 'CHECKOUT_IN_PROGRESS' });
    await vi.waitFor(() => expect(checkout.popupState()).toBe('open'));
    checkout.cancel();
    await expect(pending).resolves.toEqual({ type: 'cancelled', orderId: 'o-1' });
    expect(popup.close).toHaveBeenCalled();
    expect(states).toEqual(['opening', 'open', 'idle']);
  });

  it('popup: a failing createSession closes the window and passes the error through', async () => {
    const popup = fakePopup();
    const { checkout } = setup(undefined, () => popup);
    const error = new Error('basket invalid');
    await expect(
      checkout.pay({ presentation: 'popup', createSession: () => Promise.reject(error) }),
    ).rejects.toBe(error);
    expect(popup.close).toHaveBeenCalled();
    expect(checkout.popupState()).toBe('idle');
  });

  it('popup: a createSession that throws or returns synchronously behaves as in redirect mode', async () => {
    const popup = fakePopup();
    const { checkout } = setup(undefined, () => popup);
    const error = new Error('no basket');
    await expect(
      checkout.pay({
        presentation: 'popup',
        createSession: () => {
          throw error;
        },
      }),
    ).rejects.toBe(error);
    expect(popup.close).toHaveBeenCalled();
    expect(checkout.popupState()).toBe('idle');

    const next = fakePopup();
    const second = setup(undefined, () => next);
    const pending = second.checkout.pay({
      presentation: 'popup',
      createSession: (() => ({ paymentUrl, orderId: 'o-5' })) as never,
    });
    await vi.waitFor(() => expect(next.location.replace).toHaveBeenCalledWith(paymentUrl));
    expect(second.checkout.popupState()).toBe('open');
    second.checkout.cancel();
    await expect(pending).resolves.toEqual({ type: 'cancelled', orderId: 'o-5' });
  });

  it('handleReturn: inside the popup hands the result to the opener, which acknowledges, then closes', async () => {
    const opener = setup(undefined, () => fakePopup());
    const pending = opener.checkout.pay({ presentation: 'popup', createSession: async () => ({ paymentUrl, orderId: 'o-1' }) });
    await vi.waitFor(() => expect(opener.checkout.popupState()).toBe('open'));

    const url = 'https://shop.example/checkout/return?orderId=o-1&orderReferenceId=R-1&status=confirmed';
    const inPopup = setup(url);
    const first = inPopup.checkout.handleReturn();
    expect(inPopup.checkout.handleReturn(url)).toBe(first);
    const expected: CheckoutResult = { type: 'success', orderId: 'o-1', orderReferenceId: 'R-1' };
    await expect(first).resolves.toEqual({ result: expected, relayedToOpener: true });
    expect(inPopup.host.close).toHaveBeenCalled();
    await expect(pending).resolves.toEqual(expected);
  });

  it('handleReturn: without an opener reports the result and keeps the window', async () => {
    const { host, checkout } = setup('https://shop.example/checkout/return?orderId=o-9&status=declined');
    await expect(checkout.handleReturn()).resolves.toEqual({
      result: { type: 'failure', status: 'declined', orderId: 'o-9' },
      relayedToOpener: false,
    });
    expect(host.close).not.toHaveBeenCalled();
  });

  it('parseReturn ignores URLs outside the configured return URLs', () => {
    const { checkout } = setup('https://shop.example/account?status=confirmed&orderId=x');
    expect(checkout.parseReturn()).toBeNull();
    expect(checkout.parseReturn('https://shop.example/cart?status=cancelled')).toEqual({ type: 'cancelled' });
  });
});
