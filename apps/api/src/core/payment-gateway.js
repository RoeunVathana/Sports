import crypto from 'node:crypto';
import { ApiError } from './lib.js';

/**
 * Provider-agnostic PaymentGatewayAdapter interface.
 * Swap MockKhqrGateway with ABA PayWay, Wing, or Stripe without changing routes.
 */
export class PaymentGatewayAdapter {
  constructor(name) {
    this.name = name;
  }
  async initiate() { throw new Error('Not implemented'); }
  async capture() { throw new Error('Not implemented'); }
  async refund() { throw new Error('Not implemented'); }
}

class MockKhqrGateway extends PaymentGatewayAdapter {
  constructor() {
    super('khqr_gateway');
  }

  async initiate({ amountCents, currency, idempotencyKey }) {
    return {
      provider: this.name,
      gatewayRef: `KHQR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      status: 'CAPTURED',
      amountCents,
      currency,
      idempotencyKey
    };
  }

  async refund({ gatewayRef, amountCents }) {
    return {
      provider: this.name,
      refundRef: `RF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      gatewayRef,
      amountCents,
      status: 'COMPLETED'
    };
  }
}

export const paymentGateway = new MockKhqrGateway();

/**
 * Post balanced double-entry financial ledger rows inside a transaction.
 * Corrections must always use reversing entries; never update/delete ledger rows.
 */
export async function postDoubleEntry(txClient, { refType, refId, debitAccount, creditAccount, amountCents, currency = 'USD', note = '' }) {
  if (amountCents < 0) throw new ApiError(400, 'Ledger amount must be non-negative.');
  if (amountCents === 0) return;
  await txClient.run(
    `INSERT INTO ledger_entries (ref_type, ref_id, account, direction, amount_cents, currency, note)
     VALUES (?, ?, ?, 'DEBIT', ?, ?, ?)`,
    refType, String(refId), debitAccount, amountCents, currency, note
  );
  await txClient.run(
    `INSERT INTO ledger_entries (ref_type, ref_id, account, direction, amount_cents, currency, note)
     VALUES (?, ?, ?, 'CREDIT', ?, ?, ?)`,
    refType, String(refId), creditAccount, amountCents, currency, note
  );
}
