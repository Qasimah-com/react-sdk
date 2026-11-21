import { expect, test, type Page } from '@playwright/test';

const mockPort = Number(process.env.MOCK_QASIMHA_PORT) || 4341;
const hostedCheckout = new RegExp(`localhost:${mockPort}/pay/`);

async function startCheckout(page: Page, productId: string, lang: 'ar' | 'en' = 'ar'): Promise<void> {
  await page.addInitScript(([l]) => {
    if (sessionStorage.getItem('e2e-init')) return;
    sessionStorage.setItem('e2e-init', '1');
    localStorage.setItem('demo-store-language', l);
    localStorage.removeItem('demo-store-cart');
  }, [lang]);
  await page.goto(`/product/${productId}`);
  await page.getByRole('button', { name: lang === 'ar' ? 'اشترِ الآن' : 'Buy now' }).click();
  await expect(page).toHaveURL(/\/checkout$/);
}

function payButton(page: Page, lang: 'ar' | 'en' = 'ar') {
  return page.locator('.qasimha-pay-button button.qb', { hasText: lang === 'ar' ? 'ادفع مع قسّمها' : 'Pay with Qasimha' });
}

test('the widget renders the plan with the Qasimha logo and the riyal symbol left of the number', async ({ page }) => {
  await page.goto('/product/hp-01');
  const widget = page.locator('qasimha-widget[type="summary"]');
  await expect(widget).toContainText('4 دفعات شهرية');
  await expect(widget.locator('svg.qw-logo')).toHaveCount(1);
  const amount = widget.locator('.qw-money').first();
  await expect(amount).toHaveText('300');
  const symbolLeft = await amount.evaluate((el) => {
    const s = el.querySelector('svg')!.getBoundingClientRect();
    const n = el.querySelector('.qw-num')!.getBoundingClientRect();
    return s.right <= n.left + 1;
  });
  expect(symbolLeft).toBe(true);
  await widget.getByRole('button', { name: 'المزيد' }).click();
  const dialog = widget.getByRole('dialog', { name: 'أقساط شهرية ميسّرة' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.qw-hero-title')).toHaveText('قسّمها على راحتك');
  await expect(dialog.getByRole('tab')).toHaveCount(3);
  await expect(page.locator('qasimha-widget[type="faq"]')).toContainText('الأسئلة الشائعة');
});

test('the cart shows the benefits tile, which opens the same popup', async ({ page }) => {
  await startCheckout(page, 'hp-01');
  await page.goto('/cart');
  const tile = page.locator('qasimha-widget[inline-type="6"] button.qw-tile');
  await expect(tile).toContainText('ادفع على 4 دفعات بقيمة');
  await tile.click();
  await expect(page.locator('qasimha-widget[inline-type="6"]').getByRole('dialog')).toBeVisible();
});

test('the widget renders nothing below the minimum amount (fail closed)', async ({ page }) => {
  await page.goto('/product/bk-04');
  await expect(page.locator('qasimha-widget[type="summary"]')).toBeHidden();
});

test('redirect: approve → return page → server confirms Confirmed', async ({ page }) => {
  await startCheckout(page, 'hp-01');
  await payButton(page).click();
  await expect(page).toHaveURL(hostedCheckout);
  await page.getByRole('button', { name: 'الموافقة والدفع' }).click();
  await expect(page).toHaveURL(/\/checkout\/return\?.*status=confirmed/);
  await expect(page.getByText('تم تأكيد الطلب ودفع الدفعة الأولى.')).toBeVisible();
  await expect(page.locator('dd', { hasText: 'Confirmed' })).toBeVisible();
});

test('redirect: decline → return page shows the order is not paid', async ({ page }) => {
  await startCheckout(page, 'sw-02');
  await payButton(page).click();
  await page.getByRole('button', { name: 'محاكاة الرفض' }).click();
  await expect(page).toHaveURL(/status=declined/);
  await expect(page.getByText('لم يكتمل الدفع')).toBeVisible();
  await expect(page.locator('dd', { hasText: 'Declined' })).toBeVisible();
});

test('redirect: cancel → back on the cart with the cart kept', async ({ page }) => {
  await startCheckout(page, 'cf-03');
  await payButton(page).click();
  await page.getByRole('button', { name: 'إلغاء والعودة إلى المتجر' }).click();
  await expect(page).toHaveURL(/\/cart\?.*status=cancelled/);
  await expect(page.getByText('ألغيت عملية الدفع مع قسّمها')).toBeVisible();
  await expect(page.locator('.line')).toHaveCount(1);
});

test('popup: checkout opens in a window, result comes back to the store tab', async ({ page, context }) => {
  await startCheckout(page, 'hp-01');
  await page.getByLabel('نافذة منبثقة').check();
  const [popup] = await Promise.all([context.waitForEvent('page'), payButton(page).click()]);
  await popup.waitForURL(hostedCheckout);
  await expect(page.locator('.qb-overlay')).toContainText('أكمل الدفع في نافذة قسّمها');
  expect(page.url()).toMatch(/\/checkout$/);

  const closed = popup.waitForEvent('close');
  await popup.getByRole('button', { name: 'الموافقة والدفع' }).click();
  await closed;

  await expect(page).toHaveURL(/\/checkout\/return\?.*status=confirmed/);
  await expect(page.getByText('تم تأكيد الطلب ودفع الدفعة الأولى.')).toBeVisible();
});

test('popup: cancelling inside the window lands on the cart URL, closes the window and reports cancelled', async ({ page, context }) => {
  await startCheckout(page, 'hp-01');
  await page.getByLabel('نافذة منبثقة').check();
  const [popup] = await Promise.all([context.waitForEvent('page'), payButton(page).click()]);
  await popup.waitForURL(hostedCheckout);
  const closed = popup.waitForEvent('close');
  await popup.getByRole('button', { name: 'إلغاء والعودة إلى المتجر' }).click();
  await closed;
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByText('ألغيت عملية الدفع.')).toBeVisible();
  await expect(page.locator('.qb-overlay')).toHaveCount(0);
});

test('popup: Cancel on the overlay abandons the checkout', async ({ page, context }) => {
  await startCheckout(page, 'hp-01');
  await page.getByLabel('نافذة منبثقة').check();
  const [popup] = await Promise.all([context.waitForEvent('page'), payButton(page).click()]);
  await popup.waitForURL(hostedCheckout);
  await page.locator('.qb-overlay').getByRole('button', { name: 'إلغاء' }).click();
  await expect(page.locator('.qb-overlay')).toHaveCount(0);
  await expect(page.getByText('ألغيت عملية الدفع.')).toBeVisible();
});

test('English: language comes from the store and flips the SDK copy and direction', async ({ page }) => {
  await startCheckout(page, 'hp-01', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('.qasimha-payment-option')).toContainText('Pay in instalments with Qasimha');
  await payButton(page, 'en').click();
  await expect(page).toHaveURL(/lang=en/);
  await page.getByRole('button', { name: 'Approve and pay' }).click();
  await expect(page.getByText('Order confirmed and the first instalment is paid.')).toBeVisible();
});
