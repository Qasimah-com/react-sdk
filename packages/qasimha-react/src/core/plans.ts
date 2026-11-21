import type { Language, Plan, Plans, ResolvedConfig } from './types';

const TIMEOUT_MS = 5000;
const PLANS_PATH = '/api/v1/widget/plans';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function money(value: unknown): number | null {
  return typeof value === 'number' && isFinite(value) && value >= 0 ? value : null;
}

export function amountParam(amount: number): string | null {
  if (typeof amount !== 'number' || !isFinite(amount) || amount <= 0) return null;
  const halalas = Math.round(amount * 100);
  if (Math.abs(halalas - amount * 100) > 1e-6) return null;
  return (halalas / 100).toFixed(2);
}

function parsePlan(raw: unknown): Plan | null {
  if (!isRecord(raw)) return null;
  const instalments = raw['instalments'];
  if (typeof instalments !== 'number' || !Number.isInteger(instalments) || instalments < 1 || instalments > 60) return null;
  const instalmentAmount = money(raw['instalmentAmount']);
  const totalPayable = money(raw['totalPayable']);
  if (instalmentAmount === null || totalPayable === null) return null;
  const first = raw['firstInstalmentAmount'] === undefined ? instalmentAmount : money(raw['firstInstalmentAmount']);
  const last = raw['lastInstalmentAmount'] === undefined ? instalmentAmount : money(raw['lastInstalmentAmount']);
  const fees = raw['feesIncludingVat'] === undefined ? 0 : money(raw['feesIncludingVat']);
  if (first === null || last === null || fees === null) return null;
  return {
    instalments,
    frequency: typeof raw['frequency'] === 'string' ? raw['frequency'].toLowerCase() : 'monthly',
    instalmentAmount,
    firstInstalmentAmount: first,
    lastInstalmentAmount: last,
    feesIncludingVat: fees,
    totalPayable,
    shariaCompliant: raw['shariaCompliant'] === true,
  };
}

/** Validates the plans envelope; anything unexpected is `null` so nothing is ever shown on bad data. */
export function parsePlans(body: unknown, amount: number): Plans | null {
  if (!isRecord(body) || body['success'] !== true || !isRecord(body['data'])) return null;
  const data = body['data'];
  if (data['currency'] !== 'SAR') return null;
  const minAmount = money(data['minAmount']);
  const maxAmount = money(data['maxAmount']);
  if (minAmount === null || maxAmount === null || amount < minAmount || amount > maxAmount) return null;
  if (!Array.isArray(data['plans'])) return null;
  const plans = data['plans'].map(parsePlan).filter((plan): plan is Plan => plan !== null);
  if (plans.length === 0) return null;
  return {
    merchantName: typeof data['merchantName'] === 'string' ? data['merchantName'] : '',
    currency: 'SAR',
    minAmount,
    maxAmount,
    plans,
  };
}

/**
 * Plan quotes for an amount, from `GET /api/v1/widget/plans` with the publishable key.
 * Uses `fetch` with `credentials: 'omit'`, so your app's own fetch wrappers (auth headers, cookies)
 * never reach the Qasimha host. Results are cached per page lifetime and concurrent requests for the
 * same amount share one call. Resolves `null` on any failure.
 */
export class QasimhaPlans {
  constructor(private readonly getConfig: () => ResolvedConfig | null) {}

  private readonly cache = new Map<string, Plans>();
  private readonly inflight = new Map<string, Promise<Plans | null>>();

  getPlans(amount: number, lang?: Language): Promise<Plans | null> {
    const config = this.getConfig();
    const param = amountParam(amount);
    if (!config?.publicKey || param === null) return Promise.resolve(null);
    const language = lang ?? config.language;
    const key = [config.apiBaseUrl, config.publicKey, param, language].join('|');
    const hit = this.cache.get(key);
    if (hit) return Promise.resolve(hit);
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const job = this.request(config, param, amount, language)
      .catch(() => null)
      .then((plans) => {
        this.inflight.delete(key);
        if (plans) this.cache.set(key, plans);
        return plans;
      });
    this.inflight.set(key, job);
    return job;
  }

  private async request(config: ResolvedConfig, param: string, amount: number, lang: Language): Promise<Plans | null> {
    if (typeof fetch !== 'function' || !config.publicKey) return null;
    const params = new URLSearchParams({ amount: param, currency: 'SAR', lang });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(`${config.apiBaseUrl}${PLANS_PATH}?${params}`, {
        method: 'GET',
        headers: { 'X-Public-Key': config.publicKey, Accept: 'application/json' },
        credentials: 'omit',
        mode: 'cors',
        referrerPolicy: 'strict-origin-when-cross-origin',
        signal: controller.signal,
      });
      if (!response.ok) return null;
      return parsePlans(await response.json(), amount);
    } finally {
      clearTimeout(timer);
    }
  }
}
