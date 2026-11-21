import { QasimhaCheckoutError } from './errors';
import type { CheckoutResult, MerchantUrl } from './types';

const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);
export const MAX_RETURN_URL_LENGTH = 1024;

function invalid(field: string, message: string): QasimhaCheckoutError {
  return new QasimhaCheckoutError('INVALID_OPTIONS', `${field} ${message}`, field);
}

function parse(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function validateReturnUrl(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw invalid(field, 'is required');
  const url = value.trim();
  if (url.length > MAX_RETURN_URL_LENGTH) throw invalid(field, `must be at most ${MAX_RETURN_URL_LENGTH} characters`);
  if (url.includes('#')) throw invalid(field, 'must not carry a fragment');
  const parsed = parse(url);
  if (!parsed || !parsed.hostname) throw invalid(field, 'must be an absolute URL');
  const allowed = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname));
  if (!allowed) throw invalid(field, 'must use https (http only on localhost or 127.0.0.1)');
  return url;
}

export function validatePaymentUrl(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw invalid('paymentUrl', 'is required');
  const url = value.trim();
  const parsed = parse(url);
  const allowed =
    !!parsed &&
    !!parsed.hostname &&
    (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname)));
  if (!allowed) throw invalid('paymentUrl', 'must be an absolute https URL');
  if (parsed.username || parsed.password) throw invalid('paymentUrl', 'must not carry credentials');
  return url;
}

function samePathOrBelow(candidate: string, base: string): boolean {
  const c = candidate || '/';
  const b = base || '/';
  return c === b || c.startsWith(b.endsWith('/') ? b : b + '/');
}

/** True when `url` is one of the merchant return URLs (same origin, path equal to or below it). */
export function matchesMerchantUrl(url: string, merchantUrl: MerchantUrl): boolean {
  const candidate = parse(url);
  if (!candidate) return false;
  return [merchantUrl.success, merchantUrl.failure, merchantUrl.cancel].some((value) => {
    const base = parse(value);
    return !!base && base.origin === candidate.origin && samePathOrBelow(candidate.pathname, base.pathname);
  });
}

function nonEmpty(value: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Reads the outcome the hosted checkout appends to a return URL (`orderId`, `orderReferenceId`,
 * `status`). Returns `null` when the URL carries no `status`, i.e. it is not a Qasimha return.
 * The result is a navigation, not a proof: confirm it on your server with `orders.get`.
 */
export function parseReturnUrl(url: string, merchantUrl?: MerchantUrl | null): CheckoutResult | null {
  const parsed = parse(url);
  if (!parsed) return null;
  if (merchantUrl && !matchesMerchantUrl(url, merchantUrl)) return null;
  const params = parsed.searchParams;
  const rawStatus = params.get('status');
  if (rawStatus === null) return null;
  const status = rawStatus.trim().toLowerCase();
  const orderId = nonEmpty(params.get('orderId'));
  const orderReferenceId = nonEmpty(params.get('orderReferenceId'));
  const ids = {
    ...(orderId ? { orderId } : {}),
    ...(orderReferenceId ? { orderReferenceId } : {}),
  };
  if (status === 'confirmed') {
    if (!orderId) return { type: 'failure', status: 'unknown', ...ids };
    return { type: 'success', orderId, ...(orderReferenceId ? { orderReferenceId } : {}) };
  }
  if (status === 'cancelled' || status === 'canceled') return { type: 'cancelled', ...ids };
  return { type: 'failure', status: status || 'unknown', ...ids };
}
