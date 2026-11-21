import { QasimhaCheckoutError } from './errors';
import { validateReturnUrl } from './return-url';
import type { Language, MerchantUrl, Presentation, QasimhaConfig, QasimhaEnvironment, ResolvedConfig, WidgetOptions } from './types';

export const API_BASE_URLS: Record<QasimhaEnvironment, string> = {
  production: 'https://api.qasimha.com',
  sandbox: 'https://api-uat.qasimha.com',
};

const PUBLIC_KEY_RE = /^pk_(test|live)_[A-Za-z0-9]+$/;
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);

function invalid(field: string, message: string): QasimhaCheckoutError {
  return new QasimhaCheckoutError('INVALID_CONFIG', `${field} ${message}`, field);
}

export function isAllowedOrigin(url: URL): boolean {
  return url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
}

function validateBaseUrl(value: unknown): string {
  if (typeof value !== 'string') throw invalid('apiBaseUrl', 'must be a string');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalid('apiBaseUrl', 'must be an absolute URL');
  }
  if (!isAllowedOrigin(url)) throw invalid('apiBaseUrl', 'must use https (http only on localhost or 127.0.0.1)');
  if (url.username || url.password) throw invalid('apiBaseUrl', 'must not carry credentials');
  return url.origin;
}

const INTEGRITY_RE = /^sha(256|384|512)-[A-Za-z0-9+/]+={0,2}$/;

function validateWidget(value: unknown): WidgetOptions {
  if (typeof value !== 'object' || value === null) throw invalid('widget', 'must be an object');
  const raw = value as Partial<WidgetOptions>;
  const src = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';
  if (!src) throw invalid('widget.scriptUrl', 'is required');
  if (!src.startsWith('/') || src.startsWith('//')) {
    let url: URL;
    try {
      url = new URL(src);
    } catch {
      throw invalid('widget.scriptUrl', 'must be an absolute URL or a path on this site');
    }
    if (!isAllowedOrigin(url)) throw invalid('widget.scriptUrl', 'must use https (http only on localhost or 127.0.0.1)');
  }
  const widget: WidgetOptions = { scriptUrl: src };
  if (raw.integrity !== undefined && raw.integrity !== null && raw.integrity !== '') {
    if (typeof raw.integrity !== 'string' || !INTEGRITY_RE.test(raw.integrity)) {
      throw invalid('widget.integrity', 'must be a sha256/sha384/sha512 integrity hash');
    }
    widget.integrity = raw.integrity;
  }
  return widget;
}

export function resolveConfig(raw: QasimhaConfig): ResolvedConfig {
  if (typeof raw !== 'object' || raw === null) throw invalid('config', 'must be an object');

  let publicKey: string | null = null;
  let keyEnvironment: QasimhaEnvironment | null = null;
  if (raw.publicKey !== undefined && raw.publicKey !== null && raw.publicKey !== '') {
    const match = typeof raw.publicKey === 'string' ? PUBLIC_KEY_RE.exec(raw.publicKey) : null;
    if (!match) throw invalid('publicKey', 'must look like pk_test_… or pk_live_…');
    publicKey = raw.publicKey;
    keyEnvironment = match[1] === 'live' ? 'production' : 'sandbox';
  }

  let environment: QasimhaEnvironment = keyEnvironment ?? 'sandbox';
  if (raw.environment !== undefined) {
    if (raw.environment !== 'sandbox' && raw.environment !== 'production') {
      throw invalid('environment', 'must be sandbox or production');
    }
    if (keyEnvironment && raw.environment !== keyEnvironment && raw.apiBaseUrl === undefined) {
      throw invalid('environment', `contradicts the ${keyEnvironment} publishable key`);
    }
    environment = raw.environment;
  }

  const language: Language = raw.language === 'en' ? 'en' : 'ar';
  if (raw.language !== undefined && raw.language !== 'ar' && raw.language !== 'en') {
    throw invalid('language', 'must be ar or en');
  }

  let presentation: Presentation = 'redirect';
  if (raw.presentation !== undefined) {
    if (raw.presentation !== 'redirect' && raw.presentation !== 'popup') {
      throw invalid('presentation', 'must be redirect or popup');
    }
    presentation = raw.presentation;
  }

  let merchantUrl: MerchantUrl | null = null;
  if (raw.merchantUrl !== undefined && raw.merchantUrl !== null) {
    merchantUrl = {
      success: validateReturnUrl(raw.merchantUrl.success, 'merchantUrl.success'),
      failure: validateReturnUrl(raw.merchantUrl.failure, 'merchantUrl.failure'),
      cancel: validateReturnUrl(raw.merchantUrl.cancel ?? raw.merchantUrl.failure, 'merchantUrl.cancel'),
    };
  }

  const apiBaseUrl = raw.apiBaseUrl !== undefined ? validateBaseUrl(raw.apiBaseUrl) : API_BASE_URLS[environment];

  const widget = raw.widget !== undefined && raw.widget !== null ? validateWidget(raw.widget) : null;

  return { publicKey, language, environment, apiBaseUrl, merchantUrl, presentation, widget };
}

type Listener = () => void;

/**
 * Holds the active configuration. Set once when `QasimhaProvider` mounts; `update` switches language
 * or key at runtime. `subscribe`/`get` fit `useSyncExternalStore`.
 */
export class QasimhaConfigStore {
  private state: ResolvedConfig | null = null;
  private raw: QasimhaConfig | null = null;
  private readonly listeners = new Set<Listener>();

  readonly get = (): ResolvedConfig | null => this.state;

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get ready(): boolean {
    return this.state !== null;
  }

  get language(): Language {
    return this.state?.language ?? 'ar';
  }

  set(raw: QasimhaConfig): void {
    this.state = resolveConfig(raw);
    this.raw = { ...raw };
    for (const listener of [...this.listeners]) listener();
  }

  /** Re-resolves the configuration as given plus `patch`, so a new key or environment picks its own API host. */
  update(patch: Partial<QasimhaConfig>): void {
    const raw = this.raw;
    if (!raw) throw new QasimhaCheckoutError('NOT_CONFIGURED', 'QasimhaProvider has not loaded a configuration yet');
    this.set({ ...raw, ...patch });
  }

  require(): ResolvedConfig {
    const config = this.state;
    if (!config) throw new QasimhaCheckoutError('NOT_CONFIGURED', 'QasimhaProvider has not loaded a configuration yet');
    return config;
  }
}
