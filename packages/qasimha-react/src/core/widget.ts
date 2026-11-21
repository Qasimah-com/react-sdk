import type { QasimhaConfigStore } from './config';

declare global {
  interface Window {
    qasimhaWidgetConfig?: unknown;
    QasimhaWidget?: { refresh(): Promise<void>; version: string };
  }
}

const SCRIPT_ID = 'qasimha-widget-script';

/**
 * Loads the on-site messaging widget (`<qasimha-widget>`) once and keeps
 * `window.qasimhaWidgetConfig` in step with the SDK configuration: publishable key, language and API
 * host. A language switch re-renders every widget on the page. Started by `QasimhaProvider` when the
 * configuration has a `widget` entry.
 */
export class QasimhaWidgetLoader {
  private started = false;
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly store: QasimhaConfigStore,
    private readonly getDocument: () => Document | null = () => (typeof document === 'undefined' ? null : document),
  ) {}

  start(): void {
    if (!this.started) {
      this.started = true;
      this.unsubscribe = this.store.subscribe(() => this.sync());
    }
    this.sync();
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.started = false;
  }

  private sync(): void {
    const config = this.store.get();
    const doc = this.getDocument();
    const view = doc?.defaultView;
    if (!config?.widget || !config.publicKey || !doc || !view) return;
    view.qasimhaWidgetConfig = {
      publicKey: config.publicKey,
      lang: config.language,
      country: 'SA',
      apiBaseUrl: config.apiBaseUrl,
    };
    if (doc.getElementById(SCRIPT_ID)) {
      void view.QasimhaWidget?.refresh();
      return;
    }
    const script = doc.createElement('script');
    script.id = SCRIPT_ID;
    script.src = config.widget.scriptUrl;
    script.defer = true;
    script.crossOrigin = 'anonymous';
    if (config.widget.integrity) script.integrity = config.widget.integrity;
    doc.head.appendChild(script);
  }
}
