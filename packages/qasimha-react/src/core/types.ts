export type Language = 'ar' | 'en';

export type Presentation = 'redirect' | 'popup';

export type QasimhaEnvironment = 'sandbox' | 'production';

export interface MerchantUrl {
  success: string;
  failure: string;
  cancel: string;
}

export interface QasimhaConfig {
  /** Publishable key (`pk_test_…` / `pk_live_…`). Needed only for plan quotes (promo, payment option). */
  publicKey?: string;
  language?: Language;
  /** Inferred from the publishable key prefix when omitted. */
  environment?: QasimhaEnvironment;
  /** Overrides the API host used for plan quotes. `https`, or `http` on localhost / 127.0.0.1. */
  apiBaseUrl?: string;
  /** The return URLs your server sends on session creation; used to recognise the return in a popup. */
  merchantUrl?: MerchantUrl;
  presentation?: Presentation;
  /** Loads the on-site messaging widget (`<qasimha-widget>`) and keeps it configured from this config. */
  widget?: WidgetOptions;
}

export interface WidgetOptions {
  /** Where the widget bundle is served: an absolute https URL, or a path on your own site. */
  scriptUrl: string;
  /** Subresource-integrity hash of a pinned release (`sha384-…`, shipped as `qasimha-widget.js.sri`). */
  integrity?: string;
}

export interface ResolvedConfig {
  publicKey: string | null;
  language: Language;
  environment: QasimhaEnvironment;
  apiBaseUrl: string;
  merchantUrl: MerchantUrl | null;
  presentation: Presentation;
  widget: WidgetOptions | null;
}

export type CheckoutResult =
  | { type: 'success'; orderId: string; orderReferenceId?: string }
  | { type: 'failure'; status: string; orderId?: string; orderReferenceId?: string }
  | { type: 'cancelled'; orderId?: string; orderReferenceId?: string };

/** What your server returns after creating the session with a server SDK. */
export interface CheckoutSession {
  paymentUrl: string;
  orderId?: string;
}

export interface PayOptions {
  /** Calls your own backend, which creates the session with the secret key and returns `paymentUrl`. */
  createSession: () => Promise<CheckoutSession>;
  presentation?: Presentation;
  merchantUrl?: MerchantUrl;
}

export interface Plan {
  instalments: number;
  frequency: string;
  instalmentAmount: number;
  firstInstalmentAmount: number;
  lastInstalmentAmount: number;
  feesIncludingVat: number;
  totalPayable: number;
  shariaCompliant: boolean;
}

export interface Plans {
  merchantName: string;
  currency: 'SAR';
  minAmount: number;
  maxAmount: number;
  plans: Plan[];
}
