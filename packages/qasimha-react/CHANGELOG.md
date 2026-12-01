# Changelog

All notable changes to `@qasimha/react-sdk` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this package
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `<QasimhaProvider config | loadConfig>` — static configuration or a loader that fetches it from
  the merchant's backend, with a `fallback` until it loads; relays popup returns automatically and
  loads the widget when configured.
- `useQasimha()` — configuration, `setLanguage()`, `update()`.
- `useQasimhaCheckout()` — `pay()` (redirect or popup), `redirect()`, `parseReturn()`,
  `handleReturn()`, `reopen()`, `cancel()`, `popupState`.
- `useQasimhaReturn()` for the return page.
- `usePlans(amount, lang?)` — plan quote with the publishable key.
- Components: `<QasimhaAmount>`, `<QasimhaPromo>`, `<QasimhaPaymentOption>`, `<QasimhaPayButton>`,
  `<QasimhaPlanDialog>`, `<QasimhaWidget>`.
- Framework-free core shared with `@qasimha/angular-sdk`: same popup name and channel messages.

### Fixed

- `update()` re-resolves the configuration as it was given, so a new `pk_live_…` key or
  `environment` moves plan quotes and the widget to the matching API host instead of keeping the
  sandbox one; a patch that contradicts an explicit `environment` is refused.
- Popup `pay()` with a `createSession` that throws or returns synchronously now behaves as in
  redirect mode instead of leaving the window open and the next `pay()` refused.
- Unmounting `<QasimhaProvider>` cancels a running popup checkout and releases its channel and
  window poller.
- `<QasimhaPaymentOption>` without `selected` keeps its own selection, like `[(selected)]` in
  `@qasimha/angular-sdk`.
