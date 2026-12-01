# @qasimha/react-sdk

New to Qasimha? Start with [Getting started](../../../../docs/getting-started.md) for the overall
integration flow; this page covers the React package only.

Qasimha checkout for React apps. Your server creates the checkout session with a server SDK
(`@qasimha/sdk`, `qasimha/sdk`, `Qasimha.Sdk`, `com.qasimha:sdk`); this package
presents the hosted checkout, reads the outcome when the shopper comes back, and shows instalment
plans on product, cart and checkout pages.

- React 18 or 19, hooks and function components, StrictMode-safe
- No secret on the browser: the only credential is the publishable key (`pk_test_…` / `pk_live_…`)
- No runtime dependency besides React itself; ESM with TypeScript types
- Interoperates with `@qasimha/angular-sdk`: same popup name and `BroadcastChannel` messages

A reference store built with this package lives in [`../../demo`](../../demo), with a reference
backend in [`sdks/node/examples/demo-merchant-server`](../../../../sdks/node/examples/demo-merchant-server)
(PHP, .NET and Java versions sit beside each server SDK). The [workspace README](../../README.md)
explains how to run it.

## Minimum setup

Every page uses the same five labels: **Required**, **Conditional**, **Recommended**, **Optional**
and **Do not send**. They are explained in
[Integration requirements](../../../../docs/integration-requirements.md).

| # | What | Required |
|---|---|---|
| 1 | **Your server:** a secret key (`sk_…`) and a server SDK. This package never holds the secret key. | **Required** |
| 2 | **Your server:** a route that creates the checkout session (with `merchantUrl.success` and `merchantUrl.failure`) and returns `paymentUrl` and `orderId`. | **Required** |
| 3 | **Your server:** a route that reads the order with the secret key, for the return page. | **Required** |
| 4 | `<QasimhaProvider>` around your app, with `config` or `loadConfig`. | **Required** |
| 5 | A `createSession` function that calls route 2, given to `<QasimhaPayButton>` or `pay()`. | **Required** |
| 6 | A return route that reads the result (`useQasimhaReturn()`) and asks route 3 before it shows "paid". | **Required** |
| 7 | **Your server:** fulfil the order when you ship. | **Required** |
| 8 | `merchantUrl` in the SDK configuration. | **Recommended** |
| 9 | **Your server:** a route that returns the browser configuration. A static configuration also works. | **Recommended** |
| 10 | **Your server:** a webhook endpoint with signature verification. | **Recommended** |
| 11 | A publishable key (`pk_…`) in the configuration. | **Conditional**: required only when you show instalment plans |

Skip on a first integration: popup mode, `<QasimhaPaymentOption>`, the plan components
(`<QasimhaPromo>`, `usePlans`), `<QasimhaWidget>`, `<QasimhaAmount>` and styling.

The smallest integration that takes a payment (redirect mode, no plans, no publishable key):

```tsx
import { QasimhaProvider, QasimhaPayButton, useQasimhaReturn } from '@qasimha/react-sdk';

const createSession = () => fetch('/api/checkout', { method: 'POST' }).then((r) => r.json()); // { paymentUrl }

<QasimhaProvider config={{}}>
  <QasimhaPayButton createSession={createSession} />
</QasimhaProvider>

// On the return route (inside the provider):
const qasimha = useQasimhaReturn();   // then ask your server before you show "paid"
```

## How it fits together

```
Browser (this package)          Your backend (secret key)            Qasimha
──────────────────────          ─────────────────────────            ───────
<QasimhaProvider> ─ GET /api/qasimha/config ─▶ publishable key, return URLs
<QasimhaWidget>  ──────────────────────────────────────────────────▶ GET /widget/plans (pk_…)
<QasimhaPayButton> ─ POST /api/checkout ─▶ checkout.createSession ─▶ POST /pay/session/create
                 ◀──────── paymentUrl ─────┘
redirect / popup ──────────────────────────────────────────────────▶ hosted checkout /pay/{id}
return page ◀──────────── merchantUrl?orderId=…&status=confirmed ─────┘
useQasimhaReturn() ─ GET /api/orders/:id ─▶ orders.get ─────────────▶ GET /merchant/orders/{id}
```

## Install

Version 0.1.0 is **not yet published to npm**. Until it is, build the package from a copy of this
repository and install the resulting file. You need Node.js 20.19 or later (tested with Node.js 22
and npm 10).

```bash
# 1. In your copy of this repository: build and pack the library
cd web/react
npm ci
npm run pack      # writes packages/qasimha-react/qasimha-react-0.1.0.tgz

# 2. In your React app: keep the file in the project and install it
mkdir -p vendor
cp <path-to-repository>/web/react/packages/qasimha-react/qasimha-react-0.1.0.tgz vendor/
npm install ./vendor/qasimha-react-0.1.0.tgz
```

Your `package.json` then lists `"@qasimha/react-sdk": "file:vendor/qasimha-react-0.1.0.tgz"`.
Commit `vendor/` so your CI installs the same file. Imports are the same as for the npm package.

Once the package is published:

```bash
npm install @qasimha/react-sdk
```

Peer dependency: `react` 18.2 or later (18 or 19).

## Add the provider

Wrap the app once. The recommended setup loads the configuration from your own backend (see
[Configuration](#configuration)):

```tsx
// main.tsx
import { createRoot } from 'react-dom/client';
import { QasimhaProvider, type QasimhaConfig } from '@qasimha/react-sdk';

const loadConfig = (): Promise<QasimhaConfig> => fetch('/api/qasimha/config').then((r) => r.json());

createRoot(document.getElementById('root')!).render(
  <QasimhaProvider loadConfig={loadConfig} fallback={<Spinner />}>
    <App />
  </QasimhaProvider>,
);
```

The children render once the configuration is loaded; until then the provider renders `fallback`.
The configuration is read once, when the provider mounts. A rejected loader or an invalid
configuration goes to `onError` when given, otherwise it is thrown to the nearest error boundary.
The provider also accepts a configuration object directly (see
[Static configuration](#static-configuration)).

| Provider prop | Required | Notes |
|---|---|---|
| `config` | **Conditional**: required when you don't pass `loadConfig` | A static configuration. `config={{}}` is valid for checkout only. |
| `loadConfig` | **Conditional**: required when you don't pass `config` | Called once when the provider mounts. Never pass both. |
| `children` | **Required** | Your app. |
| `nonce` | **Conditional**: required when your CSP `style-src` uses nonces | For the small stylesheet the components add to `<head>`. |
| `onError` | **Recommended** | Without it, a failed load is thrown to the nearest error boundary. |
| `fallback` | **Optional** (default `null`) | Rendered until the configuration is loaded. |

## Configuration

The full guide for every platform is [docs/configuration.md](../../../../docs/configuration.md).
What follows is the React part.

### Options

No option is required to take a payment: an empty configuration (`{}`) works for a redirect checkout.

| Option | Required | Default | Notes |
|---|---|---|---|
| `publicKey` | **Conditional**: required when you show plans (`<QasimhaPromo>`, the plan line of `<QasimhaPaymentOption>`, `usePlans`, the widget) | — | `pk_test_…` / `pk_live_…`. Not needed to take a payment. A secret key (`sk_…`) is refused. |
| `merchantUrl` | **Recommended**. **Conditional**: required in popup mode when the return URL can open a route that does not call `useQasimhaReturn()` | — | `{ success, failure, cancel }`: the same return URLs your server sends to `createSession`. If you set it, `success` and `failure` are required; `cancel` defaults to `failure` (the TypeScript type lists it as required). See [Return URLs](#return-urls). |
| `widget` | **Conditional**: required when you use `<QasimhaWidget>` | — | `{ scriptUrl, integrity? }`: loads the Qasimha widget from where you host it and keeps it configured (key, language, API host). `scriptUrl` is required inside it; `integrity` is **Recommended**. See [the widget README](../../../../widget/README.md). |
| `language` | **Optional** (default `'ar'`) | `'ar'` | `'ar'` or `'en'`. Change it at runtime with `useQasimha().setLanguage(language)`; `useQasimha().update(patch)` changes any other option. |
| `presentation` | **Optional** (default `'redirect'`) | `'redirect'` | Default for `pay()`: `'redirect'` or `'popup'`. |
| `environment` | **Optional**. Leave it out | from the key | `'sandbox'` or `'production'`. If given, it must agree with the key prefix. |
| `apiBaseUrl` | **Optional**. Leave it out in sandbox and production | from the environment | Overrides the Qasimha API host. For testing against a local mock only. `https` only (`http` for `localhost` / `127.0.0.1`). |

### Sandbox and production

The environment follows the publishable key. There is no separate switch to set.

| Environment | Publishable key | API host used by the SDK |
|---|---|---|
| Sandbox (testing) | `pk_test_…` | `https://api-uat.qasimha.com` |
| Production | `pk_live_…` | `https://api.qasimha.com` |

Your server uses the matching secret key (`sk_test_…` or `sk_live_…`) with its server SDK. Never
mix a test key on one side with a live key on the other.

The browser only ever receives the publishable key. The secret key stays on your server.

### Recommended: configuration served by your backend

Serve the configuration from an endpoint on your own backend, and read its values from that
backend's environment variables. Switching between sandbox and production is then a server setting;
the React build is the same for both.

```js
// Your backend (Node/Express shown; any language works)
app.get('/api/qasimha/config', (req, res) => {
  const origin = process.env.STORE_ORIGIN;              // e.g. https://shop.example.com
  res.json({
    publicKey: process.env.QASIMHA_PUBLISHABLE_KEY,     // pk_test_… or pk_live_…
    language: 'ar',
    merchantUrl: {
      success: `${origin}/checkout/return`,
      failure: `${origin}/checkout/return`,
      cancel: `${origin}/cart`,
    },
  });
});
```

| Variable | Required | Sandbox | Production |
|---|---|---|---|
| `QASIMHA_API_KEY` (server SDK only, never sent to the browser) | **Required** | `sk_test_…` | `sk_live_…` |
| `STORE_ORIGIN` (base of the return URLs) | **Required** | your test site, e.g. `https://staging.shop.example.com` or `http://localhost:5173` | `https://shop.example.com` |
| `QASIMHA_PUBLISHABLE_KEY` | **Conditional**: required when you show plans | `pk_test_…` | `pk_live_…` |

Build `merchantUrl` from the same values your server passes to `checkout.createSession`, so the two
never differ. The reference backends use these variable names.

### Static configuration

If you cannot add an endpoint, pass the configuration at build time from your bundler's
environment variables. You then build once per environment. With Vite (`.env.development`,
`.env.production`; only `VITE_`-prefixed variables reach the browser):

```bash
# .env.production
VITE_QASIMHA_PUBLISHABLE_KEY=pk_live_…
VITE_STORE_ORIGIN=https://shop.example.com
```

```tsx
// main.tsx
const origin = import.meta.env.VITE_STORE_ORIGIN;

<QasimhaProvider
  config={{
    publicKey: import.meta.env.VITE_QASIMHA_PUBLISHABLE_KEY,
    language: 'ar',
    merchantUrl: {
      success: `${origin}/checkout/return`,
      failure: `${origin}/checkout/return`,
      cancel: `${origin}/cart`,
    },
  }}>
  <App />
</QasimhaProvider>
```

With Create React App or another tool that uses `process.env`, use its prefix instead, for example
`process.env.REACT_APP_QASIMHA_PUBLISHABLE_KEY`. Never put the secret key in these files: anything
in a front-end build is public.

### Return URLs

`merchantUrl` holds three addresses on your site. The hosted checkout sends the shopper to one of
them when the checkout ends:

| URL | When | `status` appended |
|---|---|---|
| `success` | The order was approved and paid. | `confirmed` |
| `failure` | The application was declined, expired or failed. | `declined`, `expired`, `failed` |
| `cancel` | The shopper chose "Cancel and return to store". Defaults to `failure` when left out. | `cancelled` |

Qasimha appends `orderId`, `orderReferenceId` and `status` to the URL (an existing query string is
kept). Rules:

- Absolute URLs, at most 1024 characters, no `#` fragment.
- `https` only; `http` is accepted for `localhost` and `127.0.0.1` during development.
- Use per-environment values: your test site in sandbox, your live site in production.
- Keep them on the same origin as the pages that start the checkout, so a popup checkout can hand
  the result back to the original tab.
- Your server sends the same URLs in `createSession`; the copy in the browser only lets the SDK
  recognise the return.

A return URL is not a proof of payment; confirm it on your server (see
[Confirm on your server](#confirm-on-your-server)). Full details:
[docs/return-url-contract.md](../../../../docs/return-url-contract.md).

### Switching to production

Unmarked steps are **Required**.

1. Get your live secret key (`sk_live_…`) from the production Merchant Portal (Settings → API Keys).
   (Conditional: only if you show plans) also get `pk_live_…`. (Conditional: only if you receive
   webhooks) also get the live webhook secret from Settings → Webhooks.
2. On your production server set the server SDK's secret key to `sk_live_…` and `STORE_ORIGIN` to
   your live `https` origin, and `QASIMHA_PUBLISHABLE_KEY=pk_live_…` if you show plans. With static
   configuration, update `.env.production` and rebuild.
3. Remove any `apiBaseUrl` or `environment` override.
4. Check that the return URLs are `https` on your live domain and match what the server sends to
   `createSession`.
5. (Conditional: only if you send a Content Security Policy and show plans or the widget) Allow
   `https://api.qasimha.com` in `connect-src`.
6. (Recommended) Place one real order end to end and confirm it with `orders.get` and the webhook.

## Pay with Qasimha

### The button

```tsx
<QasimhaPaymentOption amount={total} selected={payWithQasimha} onSelectedChange={setPayWithQasimha} />

<QasimhaPayButton
  createSession={createSession}
  presentation="redirect"
  onResult={onResult}
  onError={onError} />
```

```ts
const createSession = () =>
  fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: cart }),
  }).then((r) => r.json()); // → { paymentUrl, orderId }
```

`createSession` calls **your** backend. It prices the basket from your own catalogue and calls the
server SDK with the secret key; the browser never sends prices and never sees the key. It must
resolve with `{ paymentUrl, orderId }`: `paymentUrl` is **Required**, `orderId` is **Recommended**.

| `<QasimhaPayButton>` prop | Required | Notes |
|---|---|---|
| `createSession` | **Required** | Calls your backend. |
| `onResult` | **Conditional**: required in popup mode | The only place the outcome arrives in popup mode. Not called in redirect mode. |
| `onError` | **Recommended** | `createSession` rejected, or the session was unusable. |
| `presentation` | **Optional** (default: config `presentation`) | `'redirect'` or `'popup'`. |
| `lang` | **Optional** (default: config `language`) | |
| `label` | **Optional** | Button text. |
| `disabled` | **Optional** (default `false`) | |

`<QasimhaPaymentOption>` is an **Optional** component:

| `<QasimhaPaymentOption>` prop | Required | Notes |
|---|---|---|
| `amount` | **Required** | Basket total, at most two decimals. |
| `onSelectedChange` | **Conditional**: required when you pass `selected` | Called with `true` when the shopper picks the row. |
| `selected` | **Optional** | Without it, the row keeps its own selection. |
| `name` | **Optional** (default `'payment-method'`) | Radio group name shared with your other payment methods. |
| `lang` | **Optional** (default: config `language`) | |

### Without the component

```tsx
const { pay, popupState, reopen, cancel } = useQasimhaCheckout();

const onPay = async () => {          // call from a click handler
  const result = await pay({ createSession, presentation: 'popup' });
  // redirect: the page has navigated away (result is null)
  // popup:    result is { type: 'success' | 'failure' | 'cancelled', … }
};
```

Do not `await` anything before `pay()` in the handler: in popup mode the window must open inside
the click. `pay()` options: `createSession` is **Required**; `presentation` and `merchantUrl` are
**Optional** (default: the configuration).

### Redirect or popup

| | `redirect` (default) | `popup` |
|---|---|---|
| What happens | The page navigates to the hosted checkout; the shopper returns to your `merchantUrl`. | The checkout opens in a window above your page; your page stays. |
| Where the result arrives | Your return page (`useQasimhaReturn()`). | `pay()` resolves / `onResult` fires in the original tab. |
| Popup blockers | n/a | The window is opened before `createSession` runs, inside the click. If the browser still blocks it, the SDK falls back to redirect. |

The hosted checkout refuses to be framed (`frame-ancestors 'self'`), so there is no iframe mode.
Its `Cross-Origin-Opener-Policy` also cuts the link between the popup and your page. The SDK does
not rely on that link: when the popup reaches your return URL, your app (started by
`QasimhaProvider`) hands the result to the original tab over a same-origin `BroadcastChannel` and
closes the popup. While the popup is open, `<QasimhaPayButton>` shows an overlay with
"Open it again" and "Cancel"; `reopen()` and `cancel()` from `useQasimhaCheckout()` do the same in
code, and `popupState` (`idle` · `opening` · `open` · `lost`) drives your own overlay.

## Handle the return

```tsx
function ReturnPage() {
  const qasimha = useQasimhaReturn();
  if (!qasimha) return null; // settling (at most ~0.4 s)
  // { result: { type: 'success', orderId, orderReferenceId } | { type: 'failure', status, … } | { type: 'cancelled' } | null,
  //   relayedToOpener: boolean }   ← true inside the popup: show "you can close this window"
}
```

The hosted page appends `orderId`, `orderReferenceId` and `status` (`confirmed`, `declined`,
`expired`, `failed`, `cancelled`) to your URL. `useQasimhaCheckout().parseReturn()` reads them on
any page without side effects (the reference store uses it on the cart page for the cancel URL).

### Confirm on your server

A return URL is a navigation, not a proof — anyone can type `?status=confirmed`. Before showing
"paid", ask your backend to read the order with the secret key and act on its status:

```ts
const order = await qasimha.orders.get(orderId);       // @qasimha/sdk on your server
const paid = order.status === 'Confirmed';
```

Your server also receives the signed webhook, which is the durable record.

## The Qasimha widget

With `widget` in the configuration, `QasimhaProvider` loads the widget script once from
`widget.scriptUrl` and keeps `window.qasimhaWidgetConfig` in step with the SDK (a language switch
re-renders every widget). You host the script yourself; the
[widget README](../../../../widget/README.md) explains how. `<QasimhaWidget>` renders the
`<qasimha-widget>` element with typed attributes:

```tsx
<QasimhaWidget type="summary" amount={price} />                    {/* product page badge */}
<QasimhaWidget type="summary" inlineType={6} amount={cart.total} /> {/* cart tile */}
<QasimhaWidget type="faq" />
```

`<QasimhaWidget>` is **Optional**. It needs `widget.scriptUrl` and `publicKey` in the configuration.
`amount` is **Conditional**: required for `type="summary"`; `type` (default `summary`),
`inlineType` (default `2`), `lang`, `title`, `subTitle`, `className` and `style` are **Optional**.

A numeric `amount` is sent with two decimals. The widget carries the Qasimha identity (logo,
colours, fonts); see the widget README for every layout and option. The components below are the
React-native alternative.

## Instalment plans

**Optional**. Needs `publicKey` in the configuration and nothing on your server. On
`<QasimhaPromo>`, `amount` is **Required**; `variant` (default `badge`) and `lang` are **Optional**.

```tsx
<QasimhaPromo amount={product.price} />                   {/* bordered badge */}
<QasimhaPromo amount={product.price} variant="compact" /> {/* 4 × [symbol] 300 · Learn more */}
<QasimhaPromo amount={cart.total} variant="text" />
```

"Learn more" opens a modal with the full schedule for every plan offered. The component renders
**nothing** — never a computed number — when there is no publishable key, the amount is outside the
account's range, or the quote fails.

`usePlans(amount, lang?)` returns the same data (`{ plans: Plans | null, loading, language }`) for
your own layout. It uses `fetch` with `credentials: 'omit'`, so your own fetch wrappers (auth
headers, cookies) never reach the Qasimha host; results are cached for the page lifetime and
concurrent calls for one amount share a request.

`<QasimhaAmount amount={1200} />` renders the riyal symbol to the left of the number, in an
LTR-isolated span, on Arabic and English pages alike.

## Styling

CSS custom properties, set on any ancestor: `--qasimha-primary`, `--qasimha-on-primary`,
`--qasimha-text`, `--qasimha-muted`, `--qasimha-border`, `--qasimha-surface`, `--qasimha-bg`,
`--qasimha-radius`, `--qasimha-font-size`. The components inherit the page font; their class names
are prefixed (`qasimha-…`) and nothing global is styled.

## Framework-free core

Everything the hooks use is exported for other frameworks or tests: `resolveConfig`,
`QasimhaConfigStore`, `QasimhaCheckout`, `QasimhaPlans`, `QasimhaWidgetLoader`, `parseReturnUrl`,
`matchesMerchantUrl`, `parsePlans`, `formatAmount`, `CHANNEL_NAME`, `POPUP_NAME`.

## Errors

`QasimhaCheckoutError` with `code`:

| code | When |
|---|---|
| `INVALID_CONFIG` | `QasimhaProvider` received a bad key, environment, language, presentation, base URL or widget entry (`field` names it). |
| `INVALID_OPTIONS` | A return URL (in the configuration or in `pay()`) breaks the rules, `pay()` got no `createSession`, or the returned `paymentUrl` is not https. |
| `NOT_CONFIGURED` | A hook used outside `<QasimhaProvider>`, or `update()` before the configuration loaded. |
| `CHECKOUT_IN_PROGRESS` | `pay()` in popup mode while a popup checkout is already open. |

Errors thrown by your `createSession` are passed through unchanged (`onError` on the button).

## Security notes

- Never put a secret key (`sk_…`) in the browser; `QasimhaProvider` refuses one.
- Compute amounts on the server from your own prices.
- Confirm every outcome with `orders.get` (or the webhook) before fulfilling.
- `paymentUrl` must be `https` (`http` only on localhost); return URLs follow the same rule.
- The SDK stores nothing (no cookies, no storage) and sends nothing besides the plan quote.

## Development

From the workspace root (`web/react`):

```bash
npm ci
npm run build     # tsup → packages/qasimha-react/dist
npm test          # unit tests (vitest)
npm run e2e       # reference store end to end against the mock Qasimha (Playwright)
```
