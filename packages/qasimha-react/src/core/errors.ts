export type QasimhaErrorCode = 'INVALID_CONFIG' | 'INVALID_OPTIONS' | 'NOT_CONFIGURED' | 'CHECKOUT_IN_PROGRESS';

export class QasimhaCheckoutError extends Error {
  constructor(
    readonly code: QasimhaErrorCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'QasimhaCheckoutError';
  }
}
