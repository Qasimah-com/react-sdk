# React workspace — `@qasimha/react-sdk` and its reference store

New to Qasimha? Start with [Getting started](../../docs/getting-started.md) for the overall
integration flow. Installation and configuration for every platform:
[docs/installation.md](../../docs/installation.md), [docs/configuration.md](../../docs/configuration.md).

| Path | What it is |
|---|---|
| `packages/qasimha-react/` | The SDK, `@qasimha/react-sdk`. Read its [README](packages/qasimha-react/README.md) for install and configuration. |
| `demo/` | A reference store (Arabic/English, Vite + React Router) that uses the SDK the way a merchant integration would. Copy from it freely. |
| `../../sdks/<lang>/examples/` | Reference merchant backends — Node, PHP, .NET or Java, all exposing the same API. `npm run server` starts the Node one. |
| `e2e/` | Playwright tests that drive the reference store end to end. |

The reference store imports the SDK from source (`packages/qasimha-react/src`), so there is
nothing to build before running it.

## Minimum setup

To integrate the package in your own app, follow **Minimum setup** in the
[package README](packages/qasimha-react/README.md#minimum-setup): it lists what is **Required** (a server
integration with the secret key, `<QasimhaProvider>`, a `createSession` function, a return route that confirms
on your server) and what is optional. The labels are explained in
[Integration requirements](../../docs/integration-requirements.md).

To run the reference store in this folder, nothing needs configuring: every variable below is
**Optional**, and without keys the store runs against a mock.

## Build the package

`@qasimha/react-sdk` 0.1.0 is not yet on npm. Build an installable file from this folder:

```bash
npm ci
npm run pack        # packages/qasimha-react/qasimha-react-0.1.0.tgz
```

Then install it in your app as described in the
[package README](packages/qasimha-react/README.md#install).

## Run the reference store

The Node backend builds the Node server SDK and the widget before it starts, so install their
dependencies once:

```bash
npm --prefix ../../sdks/node ci
npm --prefix ../../widget ci
```

Then two terminals, from this folder:

```bash
npm ci
npm run server      # Node reference backend on http://localhost:4300, return URLs on :4240
```

```bash
npm run demo        # store on http://localhost:4240 (proxies /api to :4300)
```

| Variable | Required | Default | |
|---|---|---|---|
| `DEMO_PORT` | **Optional** (default `4240`) | `4240` | Port of the store (Vite). |
| `DEMO_BACKEND_URL` | **Optional** (default `http://127.0.0.1:4300`) | `http://127.0.0.1:4300` | Where the store proxies `/api`. |

### Any backend

Every reference backend (`sdks/node`, `sdks/php`, `sdks/dotnet`, `sdks/java` → `examples/`)
exposes the same API ([contract](../../docs/demo-merchant-backend.md)), so the store runs unchanged
against any of them: start one, then point the store at its port.

```bash
DEMO_BACKEND_URL=http://127.0.0.1:4300 npm run demo
```

The backend builds the return URLs from `STORE_ORIGIN`; set it to this store's origin
(`http://localhost:4240`) so the hosted checkout comes back here. `npm run server` does that for
the Node backend. To run beside the Angular reference store (which uses 4200/4300/4301), give this
store its own backend:

```bash
PORT=4340 MOCK_QASIMHA_PORT=4341 npm run server
DEMO_BACKEND_URL=http://127.0.0.1:4340 npm run demo
```

### Mock mode (default)

With no key set, the Node backend starts a **mock Qasimha** (port `MOCK_QASIMHA_PORT`, default
4301): session create, order read, plan quotes and a hosted checkout page with "Approve",
"Simulate decline" and "Cancel" buttons. It is a different origin from the store, like the real
checkout, so the redirect and popup flows behave the same as with Qasimha.

### Sandbox mode

```bash
QASIMHA_API_KEY=sk_test_… \
QASIMHA_PUBLISHABLE_KEY=pk_test_… \
npm run server
```

In sandbox mode `QASIMHA_API_KEY` is **Required** (it is what switches the backend off the mock) and
`QASIMHA_PUBLISHABLE_KEY` is **Conditional**: required for the store to quote real plans.
`QASIMHA_WEBHOOK_SECRET` is **Conditional**: required to verify webhooks.

With `pk_test_…` / `sk_test_…` keys the backend talks to the sandbox,
`https://api-uat.qasimha.com`. The store then quotes real plans and sends the shopper to
the sandbox hosted checkout (phone OTP, Nafath, card); the return comes back to `localhost:4240`.
`QASIMHA_BASE_URL` overrides the API host, for testing only. The backend serves the browser
configuration from `GET /api/qasimha/config`, the pattern recommended in the
[package README](packages/qasimha-react/README.md#configuration).

### What to look at

1. **Products** — every price carries the Qasimha widget (`inlineType={1}`); the backpack (64) is
   below the account minimum, so no instalment line appears (fail closed).
2. **Product page** — the widget badge, "Learn more" (the branded popup) and the FAQ.
   **Cart** — the "Savings and benefits" tile (`inlineType={6}`).
3. **Checkout** — `<QasimhaPaymentOption>` in the payment list and `<QasimhaPayButton>`;
   switch *Redirect* / *Popup*.
4. **Hosted checkout** — approve, decline or cancel.
5. **Return page** — what the SDK read from the URL, then the server's `orders.get` confirmation.
6. **How to integrate** — the code for each step, as used by this store.
7. Toggle **English** in the header: the store and the SDK switch language and direction together.

## Tests

```bash
npm test            # SDK unit tests (vitest)
npm run typecheck
npm run lint
npm run build       # the package → packages/qasimha-react/dist
npm run build:demo  # production build of the reference store → dist/demo
npm run e2e         # end-to-end flows against the mock
```

`npm run e2e` starts the Node backend in mock mode on `DEMO_BACKEND_PORT` (default 4340) with its
mock on `MOCK_QASIMHA_PORT` (4341), and the store on `DEMO_PORT` (4240); servers already running on
those ports are reused. The Node SDK and the widget bundle must be built first:

```bash
npm --prefix ../../sdks/node ci && npm --prefix ../../sdks/node run build
npm --prefix ../../sdks/node/examples/demo-merchant-server install
npm --prefix ../../widget ci && npm --prefix ../../widget run build
```
