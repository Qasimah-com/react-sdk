import { expect, test, type Page } from '@playwright/test';

const mockPort = Number(process.env.MOCK_QASIMHA_PORT) || 4341;
const hostedCheckout = new RegExp(`localhost:${mockPort}/pay/`);

async function startCheckout(page: Page, lang: 'ar' | 'en' = 'ar'): Promise<void> {
  await page.addInitScript(([l]) => {
    if (sessionStorage.getItem('e2e-init')) return;
    sessionStorage.setItem('e2e-init', '1');
    localStorage.setItem('demo-store-language', l);
    localStorage.removeItem('demo-store-cart');
  }, [lang]);
  await page.goto('/product/hp-01');
  await page.getByRole('button', { name: lang === 'ar' ? 'اشترِ الآن' : 'Buy now' }).click();
  await expect(page).toHaveURL(/\/checkout$/);
}

function payButton(page: Page) {
  return page.locator('.qasimha-pay-button button.qb');
}

async function patchConfig(page: Page, patch: Record<string, unknown>): Promise<void> {
  await page.route('**/api/qasimha/config', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), ...patch } });
  });
}

async function expectRiyalLeft(page: Page): Promise<void> {
  const amounts = await page.locator('.qasimha-amount').evaluateAll((nodes) =>
    nodes
      .map((el) => {
        const symbol = el.querySelector('svg')!.getBoundingClientRect();
        const number = el.querySelector('.qasimha-num')!.getBoundingClientRect();
        return { dir: el.getAttribute('dir'), visible: symbol.width > 0, left: symbol.right <= number.left + 1 };
      })
      .filter((a) => a.visible),
  );
  expect(amounts.length).toBeGreaterThan(3);
  expect(amounts.filter((a) => a.dir !== 'ltr' || !a.left)).toEqual([]);
  const text = await page.evaluate(() =>
    [document.body.innerText, ...[...document.querySelectorAll('qasimha-widget')].map((w) => w.shadowRoot?.textContent ?? '')].join('\n'),
  );
  expect(text).not.toMatch(/\bSAR\b|\bSR\b|ريال|﷼/);
}

test('StrictMode: the configuration loads once, with one stylesheet and one widget script', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __configLoads: number };
    w.__configLoads = 0;
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (String(input instanceof Request ? input.url : input).endsWith('/api/qasimha/config')) w.__configLoads++;
      return fetch(input, init);
    };
  });
  await startCheckout(page);
  await expect(page.locator('.qasimha-payment-option')).toContainText('4 دفعات شهرية بقيمة');
  await page.getByRole('link', { name: 'المنتجات' }).click();
  await expect(page.locator('qasimha-widget').first()).toContainText('دفعات');
  expect(await page.evaluate(() => (window as unknown as { __configLoads: number }).__configLoads)).toBe(1);
  await expect(page.locator('style#qasimha-react-styles')).toHaveCount(1);
  await expect(page.locator('script#qasimha-widget-script')).toHaveCount(1);
});

test('every amount shows the riyal symbol left of the number, in Arabic and in English', async ({ page }) => {
  await startCheckout(page);
  await expect(page.locator('.qasimha-payment-option')).toContainText('4 دفعات شهرية بقيمة');
  await expectRiyalLeft(page);
  await page.locator('.qasimha-payment-option').getByRole('button', { name: 'المزيد' }).click();
  const dialog = page.locator('dialog.qasimha-plan-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('dir', 'rtl');
  await expectRiyalLeft(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.qasimha-payment-option input[type=radio]')).toBeChecked();

  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('.qasimha-payment-option')).toContainText('4 monthly payments of');
  await expectRiyalLeft(page);
});

test('a failed plan quote leaves Qasimha selectable and payable, and hides the widget', async ({ page }) => {
  await page.route('**/api/v1/widget/plans**', (route) => route.abort('connectionrefused'));
  await startCheckout(page);
  await expect(page.locator('.qasimha-payment-option')).toContainText('قسّم مشترياتك على دفعات شهرية ميسّرة.');
  await expect(page.locator('qasimha-widget[type="summary"]')).toBeHidden();
  await payButton(page).click();
  await expect(page).toHaveURL(hostedCheckout);
});

test('without a publishable key the store still pays, with no quotes and no widget', async ({ page }) => {
  await patchConfig(page, { publicKey: null });
  await startCheckout(page);
  await expect(page.locator('.qasimha-payment-option')).toContainText('قسّم مشترياتك على دفعات شهرية ميسّرة.');
  await expect(page.locator('script#qasimha-widget-script')).toHaveCount(0);
  await payButton(page).click();
  await expect(page).toHaveURL(hostedCheckout);
});

for (const presentation of ['redirect', 'popup'] as const) {
  test(`${presentation}: a network failure creating the session is reported and the button works again`, async ({ page, context }) => {
    await page.route('**/api/checkout', (route) => route.abort('connectionrefused'));
    await startCheckout(page);
    if (presentation === 'popup') await page.getByLabel('نافذة منبثقة').check();
    const popups: unknown[] = [];
    context.on('page', (p) => popups.push(p));
    await payButton(page).click();
    await expect(page.locator('.banner-err')).toBeVisible();
    await expect(page.locator('.qb-overlay')).toHaveCount(0);
    await expect(payButton(page)).toBeEnabled();
    expect(page.url()).toMatch(/\/checkout$/);
    if (presentation === 'popup') {
      expect(popups).toHaveLength(1);
      await expect.poll(() => context.pages().length).toBe(1);
    }
  });
}

test('an invalid publishable key shows the store error instead of a blank page', async ({ page }) => {
  await patchConfig(page, { publicKey: 'sk_test_secret' });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('publicKey must look like pk_test_');
});

test('an unreachable backend shows the store error instead of a blank page', async ({ page }) => {
  await page.route('**/api/qasimha/config', (route) => route.fulfill({ status: 502, body: '' }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('GET /api/qasimha/config failed: 502');
});

test('popup: once the checkout ends the SDK keeps no channel or window poller open', async ({ page, context }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __open: number; __pollers: Set<number> };
    w.__open = 0;
    w.__pollers = new Set();
    const Native = window.BroadcastChannel;
    window.BroadcastChannel = class extends Native {
      private counted = true;
      constructor(name: string) {
        super(name);
        w.__open++;
      }
      override close(): void {
        if (this.counted) w.__open--;
        this.counted = false;
        super.close();
      }
    };
    const setInterval = window.setInterval.bind(window);
    const clearInterval = window.clearInterval.bind(window);
    window.setInterval = ((handler: TimerHandler, ms?: number, ...args: unknown[]) => {
      const id = setInterval(handler, ms, ...args);
      if (ms === 500) w.__pollers.add(id);
      return id;
    }) as typeof window.setInterval;
    window.clearInterval = ((id?: number) => {
      if (id !== undefined) w.__pollers.delete(id);
      clearInterval(id);
    }) as typeof window.clearInterval;
  });
  const leftovers = () =>
    page.evaluate(() => {
      const w = window as unknown as { __open: number; __pollers: Set<number> };
      return { channels: w.__open, pollers: w.__pollers.size };
    });

  await startCheckout(page);
  await page.getByLabel('نافذة منبثقة').check();
  let [popup] = await Promise.all([context.waitForEvent('page'), payButton(page).click()]);
  await popup.waitForURL(hostedCheckout);
  expect(await leftovers()).toEqual({ channels: 1, pollers: 1 });
  await page.locator('.qb-overlay').getByRole('button', { name: 'إلغاء' }).click();
  await expect(page.locator('.qb-overlay')).toHaveCount(0);
  expect(await leftovers()).toEqual({ channels: 0, pollers: 0 });

  [popup] = await Promise.all([context.waitForEvent('page'), payButton(page).click()]);
  await popup.waitForURL(hostedCheckout);
  const closed = popup.waitForEvent('close');
  await popup.getByRole('button', { name: 'الموافقة والدفع' }).click();
  await closed;
  await expect(page.getByText('تم تأكيد الطلب ودفع الدفعة الأولى.')).toBeVisible();
  await expect.poll(leftovers).toEqual({ channels: 0, pollers: 0 });
});
