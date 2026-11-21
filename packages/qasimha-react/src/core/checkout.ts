import type { QasimhaConfigStore } from './config';
import { QasimhaCheckoutError } from './errors';
import { COPY } from './i18n';
import { parseReturnUrl, validatePaymentUrl, validateReturnUrl } from './return-url';
import type { CheckoutResult, CheckoutSession, Language, MerchantUrl, PayOptions } from './types';

export const CHANNEL_NAME = 'qasimha-checkout';
export const POPUP_NAME = 'qasimha_checkout';
const ACK_TIMEOUT_MS = 400;
const POLL_MS = 500;

type ChannelMessage =
  | { kind: 'result'; id: string; result: CheckoutResult }
  | { kind: 'ack'; id: string };

export interface QasimhaReturn {
  /** The outcome read from the URL, or `null` when the URL is not a Qasimha return. */
  result: CheckoutResult | null;
  /** True when this page was the checkout popup and the result was handed to the opening tab. */
  relayedToOpener: boolean;
}

export type PopupState = 'idle' | 'opening' | 'open' | 'lost';

interface PendingPopup {
  win: Window | null;
  paymentUrl: string | null;
  orderId?: string;
  leftOrigin: boolean;
  merchantUrl: MerchantUrl | null;
  resolve: (result: CheckoutResult) => void;
  channel: BroadcastChannel | null;
  timer: ReturnType<typeof setInterval> | null;
}

function randomId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function validateMerchantUrl(value: MerchantUrl): MerchantUrl {
  return {
    success: validateReturnUrl(value.success, 'merchantUrl.success'),
    failure: validateReturnUrl(value.failure, 'merchantUrl.failure'),
    cancel: validateReturnUrl(value.cancel ?? value.failure, 'merchantUrl.cancel'),
  };
}

/**
 * Starts the hosted Qasimha checkout and reports the outcome.
 *
 * - `redirect` (default): the page navigates to the hosted checkout; the shopper comes back to your
 *   return URL, where `handleReturn()` (or `useQasimhaReturn()`) reads the outcome.
 * - `popup`: the checkout opens in a window above your page; `pay()` resolves with the outcome once
 *   the window reaches your return URL. The hosted page cannot be framed, so there is no iframe mode.
 *
 * The SDK never holds a secret key and never creates a session itself: `createSession` calls your
 * backend, which uses a server SDK. Always confirm the outcome on your server before showing "paid".
 */
export class QasimhaCheckout {
  private pendingPopup: PendingPopup | null = null;
  private readonly returns = new Map<string, Promise<QasimhaReturn>>();
  private state: PopupState = 'idle';
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly store: QasimhaConfigStore,
    private readonly view: () => Window | null = () => (typeof window === 'undefined' ? null : window),
  ) {}

  /** `open` while a popup checkout runs; `lost` when the window can no longer be observed. */
  readonly popupState = (): PopupState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setPopupState(next: PopupState): void {
    if (this.state === next) return;
    this.state = next;
    for (const listener of [...this.listeners]) listener();
  }

  private get window(): Window {
    const view = this.view();
    if (!view) throw new QasimhaCheckoutError('INVALID_OPTIONS', 'QasimhaCheckout needs a browser window');
    return view;
  }

  private get language(): Language {
    return this.store.get()?.language ?? 'ar';
  }

  /** Sends the browser to the hosted checkout. */
  redirect(paymentUrl: string): void {
    this.window.location.assign(validatePaymentUrl(paymentUrl));
  }

  /**
   * Creates the session through your backend and presents the checkout. Call it from a click
   * handler: in popup mode the window is opened before `createSession` runs so that popup blockers
   * allow it. Resolves with the outcome in popup mode; in redirect mode the page navigates away.
   */
  async pay(options: PayOptions): Promise<CheckoutResult | null> {
    if (typeof options?.createSession !== 'function') {
      throw new QasimhaCheckoutError('INVALID_OPTIONS', 'createSession must be a function', 'createSession');
    }
    const config = this.store.get();
    const presentation = options.presentation ?? config?.presentation ?? 'redirect';
    const merchantUrl = options.merchantUrl ? validateMerchantUrl(options.merchantUrl) : (config?.merchantUrl ?? null);

    if (presentation === 'redirect') {
      const session = await options.createSession();
      this.redirect(session.paymentUrl);
      return null;
    }

    if (this.pendingPopup) {
      throw new QasimhaCheckoutError('CHECKOUT_IN_PROGRESS', 'a Qasimha checkout window is already open');
    }

    const win = this.openPopup('about:blank');
    if (!win) {
      const session = await options.createSession();
      this.redirect(session.paymentUrl);
      return null;
    }
    this.writeLoadingPage(win);

    return new Promise<CheckoutResult>((resolve, reject) => {
      this.pendingPopup = {
        win,
        paymentUrl: null,
        leftOrigin: false,
        merchantUrl,
        resolve,
        channel: this.listen(),
        timer: null,
      };
      this.setPopupState('opening');
      this.watchWindow();

      new Promise<CheckoutSession>((resolveSession) => resolveSession(options.createSession()))
        .then((session: CheckoutSession) => {
          const pending = this.pendingPopup;
          if (!pending) return;
          pending.paymentUrl = validatePaymentUrl(session.paymentUrl);
          if (session.orderId) pending.orderId = session.orderId;
          if (pending.win && !pending.win.closed) {
            pending.win.location.replace(pending.paymentUrl);
            this.setPopupState('open');
          } else {
            this.finish({ type: 'cancelled' });
          }
        })
        .catch((error: unknown) => {
          this.closeWindow();
          this.teardown();
          reject(error);
        });
    });
  }

  /** Reopens the checkout window when the shopper closed or lost it. */
  reopen(): void {
    const pending = this.pendingPopup;
    if (!pending?.paymentUrl) return;
    const win = this.openPopup(pending.paymentUrl);
    if (!win) return;
    pending.win = win;
    pending.leftOrigin = false;
    this.setPopupState('open');
  }

  /** Abandons a running popup checkout; `pay()` resolves with `cancelled`. */
  cancel(): void {
    this.closeWindow();
    this.finish({ type: 'cancelled', ...(this.pendingPopup?.orderId ? { orderId: this.pendingPopup.orderId } : {}) });
  }

  /** Reads a return URL without side effects. */
  parseReturn(url: string = this.window.location.href, merchantUrl?: MerchantUrl): CheckoutResult | null {
    return parseReturnUrl(url, merchantUrl ?? this.store.get()?.merchantUrl ?? null);
  }

  /**
   * Call on your return page. Reads the outcome from the URL; when this page is the checkout popup,
   * hands the outcome to the tab that opened it and closes the window. `QasimhaProvider` already
   * does this at startup for any URL matching the configured `merchantUrl`; repeated calls for the
   * same URL share one answer.
   */
  handleReturn(url: string = this.window.location.href, merchantUrl?: MerchantUrl): Promise<QasimhaReturn> {
    const cached = this.returns.get(url);
    if (cached) return cached;
    const job = this.relay(url, merchantUrl);
    this.returns.set(url, job);
    return job;
  }

  private async relay(url: string, merchantUrl?: MerchantUrl): Promise<QasimhaReturn> {
    const result = this.parseReturn(url, merchantUrl);
    if (!result || typeof BroadcastChannel === 'undefined') return { result, relayedToOpener: false };

    const id = randomId();
    const channel = new BroadcastChannel(CHANNEL_NAME);
    const acked = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), ACK_TIMEOUT_MS);
      channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
        if (event.data?.kind === 'ack' && event.data.id === id) {
          clearTimeout(timer);
          resolve(true);
        }
      };
      channel.postMessage({ kind: 'result', id, result } satisfies ChannelMessage);
    });
    channel.close();
    if (acked) this.window.close();
    return { result, relayedToOpener: acked };
  }

  private openPopup(url: string): Window | null {
    const host = this.window;
    const width = 480;
    const height = 760;
    const left = Math.max(0, Math.round(host.screenX + (host.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(host.screenY + (host.outerHeight - height) / 2));
    return host.open(url, POPUP_NAME, `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
  }

  private writeLoadingPage(win: Window): void {
    try {
      const copy = COPY[this.language];
      const doc = win.document;
      doc.title = copy.popupLoadingTitle;
      doc.documentElement.lang = this.language;
      doc.documentElement.dir = this.language === 'ar' ? 'rtl' : 'ltr';
      const body = doc.body ?? doc.documentElement.appendChild(doc.createElement('body'));
      body.style.cssText =
        'margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#1f2937;background:#f8faf9';
      const message = doc.createElement('p');
      message.textContent = copy.popupLoading;
      body.replaceChildren(message);
    } catch {
      // The window is already somewhere else; nothing to draw.
    }
  }

  private listen(): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
      const message = event.data;
      const pending = this.pendingPopup;
      if (!pending || message?.kind !== 'result') return;
      const result = message.result;
      const resultOrderId = 'orderId' in result ? result.orderId : undefined;
      if (pending.orderId && resultOrderId && resultOrderId !== pending.orderId) return;
      channel.postMessage({ kind: 'ack', id: message.id } satisfies ChannelMessage);
      this.finish(result);
    };
    return channel;
  }

  private watchWindow(): void {
    const pending = this.pendingPopup;
    if (!pending) return;
    pending.timer = setInterval(() => {
      const current = this.pendingPopup;
      if (!current) return;
      const win = current.win;
      if (!win || win.closed) {
        if (current.leftOrigin) {
          this.setPopupState('lost');
        } else if (current.paymentUrl === null) {
          this.cancel();
        } else {
          this.setPopupState('lost');
        }
        return;
      }
      try {
        const href = win.location.href;
        if (current.paymentUrl && href && href !== 'about:blank') {
          const result = this.parseReturn(href, current.merchantUrl ?? undefined);
          if (result) {
            this.closeWindow();
            this.finish(result);
          }
        }
      } catch {
        current.leftOrigin = true;
      }
    }, POLL_MS);
  }

  private closeWindow(): void {
    const win = this.pendingPopup?.win;
    try {
      if (win && !win.closed) win.close();
    } catch {
      // Cross-origin-isolated windows may refuse; the return page closes itself.
    }
  }

  private finish(result: CheckoutResult): void {
    const pending = this.pendingPopup;
    if (!pending) return;
    this.teardown();
    pending.resolve(result);
  }

  private teardown(): void {
    const pending = this.pendingPopup;
    if (!pending) return;
    if (pending.timer !== null) clearInterval(pending.timer);
    pending.channel?.close();
    this.pendingPopup = null;
    this.setPopupState('idle');
  }
}
