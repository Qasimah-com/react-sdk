import { describe, expect, it } from 'vitest';
import { QasimhaConfigStore, resolveConfig } from '../src/core/config';
import { QasimhaCheckoutError } from '../src/core/errors';
import { formatAmount } from '../src/core/money';
import { QasimhaPlans, amountParam, parsePlans } from '../src/core/plans';
import { matchesMerchantUrl, parseReturnUrl, validatePaymentUrl } from '../src/core/return-url';

const merchantUrl = {
  success: 'https://shop.example/checkout/return?cart=1',
  failure: 'https://shop.example/checkout/return?cart=1',
  cancel: 'https://shop.example/cart',
};

describe('parseReturnUrl', () => {
  it('reads a confirmed return', () => {
    expect(
      parseReturnUrl('https://shop.example/checkout/return?cart=1&orderId=abc&orderReferenceId=R%2F1&status=confirmed', merchantUrl),
    ).toEqual({ type: 'success', orderId: 'abc', orderReferenceId: 'R/1' });
  });

  it('maps declined, expired and failed to failure', () => {
    for (const status of ['declined', 'expired', 'failed']) {
      expect(parseReturnUrl(`https://shop.example/checkout/return?orderId=x&status=${status}`, merchantUrl)).toEqual({
        type: 'failure',
        status,
        orderId: 'x',
      });
    }
  });

  it('reads a cancel on the cancel URL', () => {
    expect(parseReturnUrl('https://shop.example/cart?orderId=x&status=cancelled', merchantUrl)).toEqual({
      type: 'cancelled',
      orderId: 'x',
    });
  });

  it('treats confirmed without an order id as a failure', () => {
    expect(parseReturnUrl('https://shop.example/checkout/return?status=confirmed', merchantUrl)).toEqual({
      type: 'failure',
      status: 'unknown',
    });
  });

  it('ignores URLs without a status and URLs on other origins or paths', () => {
    expect(parseReturnUrl('https://shop.example/checkout/return?orderId=x', merchantUrl)).toBeNull();
    expect(parseReturnUrl('https://evil.example/checkout/return?status=confirmed&orderId=x', merchantUrl)).toBeNull();
    expect(parseReturnUrl('https://shop.example/account?status=confirmed&orderId=x', merchantUrl)).toBeNull();
  });

  it('matches paths below a return URL but not look-alike prefixes', () => {
    expect(matchesMerchantUrl('https://shop.example/cart/items', merchantUrl)).toBe(true);
    expect(matchesMerchantUrl('https://shop.example/cartoon', merchantUrl)).toBe(false);
  });
});

describe('validatePaymentUrl', () => {
  it('accepts https and local http', () => {
    expect(validatePaymentUrl('https://checkout.example.com/pay/1')).toBe('https://checkout.example.com/pay/1');
    expect(validatePaymentUrl('http://localhost:4301/pay/1')).toBe('http://localhost:4301/pay/1');
  });

  it('refuses plain http, javascript: and credentials', () => {
    for (const url of ['http://checkout.example.com/pay/1', 'javascript:alert(1)', 'https://u:p@checkout.example.com/pay', '']) {
      expect(() => validatePaymentUrl(url)).toThrow(QasimhaCheckoutError);
    }
  });
});

describe('resolveConfig', () => {
  it('infers the environment and API host from the publishable key', () => {
    expect(resolveConfig({ publicKey: 'pk_live_abc' })).toMatchObject({ environment: 'production', apiBaseUrl: 'https://api.qasimha.com' });
    expect(resolveConfig({ publicKey: 'pk_test_abc' })).toMatchObject({
      environment: 'sandbox',
      apiBaseUrl: 'https://api-uat.qasimha.com',
      language: 'ar',
      presentation: 'redirect',
    });
  });

  it('refuses a secret key, a contradicting environment and an insecure base URL', () => {
    expect(() => resolveConfig({ publicKey: 'sk_test_abc' })).toThrow(/publicKey/);
    expect(() => resolveConfig({ publicKey: 'pk_live_abc', environment: 'sandbox' })).toThrow(/environment/);
    expect(() => resolveConfig({ apiBaseUrl: 'http://api.example.com' })).toThrow(/apiBaseUrl/);
  });

  it('defaults the cancel URL to the failure URL', () => {
    const config = resolveConfig({ merchantUrl: { success: 'https://s.example/r', failure: 'https://s.example/f' } as never });
    expect(config.merchantUrl?.cancel).toBe('https://s.example/f');
  });
});

describe('QasimhaConfigStore.update', () => {
  it('derives the API host from the new key or environment', () => {
    const store = new QasimhaConfigStore();
    store.set({ publicKey: 'pk_test_abc', language: 'ar' });
    store.update({ publicKey: 'pk_live_abc' });
    expect(store.get()).toMatchObject({ environment: 'production', apiBaseUrl: 'https://api.qasimha.com', language: 'ar' });

    const keyless = new QasimhaConfigStore();
    keyless.set({});
    keyless.update({ environment: 'production' });
    expect(keyless.get()).toMatchObject({ environment: 'production', apiBaseUrl: 'https://api.qasimha.com' });
  });

  it('keeps an explicit API host and refuses a patch that contradicts the configuration', () => {
    const store = new QasimhaConfigStore();
    store.set({ publicKey: 'pk_test_abc', apiBaseUrl: 'http://localhost:4301' });
    store.update({ language: 'en' });
    expect(store.get()).toMatchObject({ apiBaseUrl: 'http://localhost:4301', language: 'en' });

    const pinned = new QasimhaConfigStore();
    pinned.set({ publicKey: 'pk_test_abc', environment: 'sandbox' });
    expect(() => pinned.update({ publicKey: 'pk_live_abc' })).toThrow(/environment/);
    expect(pinned.get()).toMatchObject({ publicKey: 'pk_test_abc', apiBaseUrl: 'https://api-uat.qasimha.com' });
  });
});

describe('plans', () => {
  const body = {
    success: true,
    data: {
      merchantName: 'Store',
      currency: 'SAR',
      minAmount: 100,
      maxAmount: 4000,
      plans: [{ instalments: 4, frequency: 'Monthly', instalmentAmount: 300, totalPayable: 1200, shariaCompliant: true }],
    },
  };

  it('parses a valid envelope and fills optional amounts', () => {
    expect(parsePlans(body, 1200)?.plans[0]).toEqual({
      instalments: 4,
      frequency: 'monthly',
      instalmentAmount: 300,
      firstInstalmentAmount: 300,
      lastInstalmentAmount: 300,
      feesIncludingVat: 0,
      totalPayable: 1200,
      shariaCompliant: true,
    });
  });

  it('fails closed on out-of-range amounts, other currencies and empty plans', () => {
    expect(parsePlans(body, 50)).toBeNull();
    expect(parsePlans({ ...body, data: { ...body.data, currency: 'USD' } }, 1200)).toBeNull();
    expect(parsePlans({ ...body, data: { ...body.data, plans: [] } }, 1200)).toBeNull();
    expect(parsePlans({ success: false }, 1200)).toBeNull();
  });

  it('formats the amount parameter to two decimals and refuses sub-halala values', () => {
    expect(amountParam(1200)).toBe('1200.00');
    expect(amountParam(899.5)).toBe('899.50');
    expect(amountParam(1.005)).toBeNull();
    expect(amountParam(0)).toBeNull();
  });

  it('sends only the publishable key, without credentials, and shares one request per amount', async () => {
    const calls: Array<[string, RequestInit]> = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;
    try {
      const store = new QasimhaConfigStore();
      store.set({ publicKey: 'pk_test_abc', apiBaseUrl: 'http://localhost:4301' });
      const plans = new QasimhaPlans(store.get);
      const [a, b] = await Promise.all([plans.getPlans(1200), plans.getPlans(1200)]);
      expect(a).toEqual(b);
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toBe('http://localhost:4301/api/v1/widget/plans?amount=1200.00&currency=SAR&lang=ar');
      expect(calls[0][1].credentials).toBe('omit');
      expect(calls[0][1].headers).toEqual({ 'X-Public-Key': 'pk_test_abc', Accept: 'application/json' });
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('formatAmount', () => {
  it('groups thousands and shows halalas only when present', () => {
    expect(formatAmount(1200)).toBe('1,200');
    expect(formatAmount(306.25)).toBe('306.25');
    expect(formatAmount(1076.6)).toBe('1,076.60');
  });
});
