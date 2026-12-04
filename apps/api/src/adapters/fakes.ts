import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  EmailProvider,
  MediaStorageProvider,
  PaymentProvider,
  PaymentStatus,
  PaymentWebhookEvent,
  SmsProvider,
} from './adapters';

export function signFakeWebhook(rawBody: Buffer | string): string {
  return createHmac('sha256', process.env.WEBHOOK_SECRET || 'dev-webhook-secret')
    .update(rawBody)
    .digest('hex');
}

/** Implémentations FICTIVES pour le développement et les tests. Elles n'envoient rien. */

export class FakeSmsProvider implements SmsProvider {
  readonly sent: { to: string; message: string }[] = [];
  async send(to: string, message: string): Promise<void> {
    this.sent.push({ to, message });
  }
}

export class FakeEmailProvider implements EmailProvider {
  readonly configured = false;
  readonly sent: { to: string; subject: string; html: string }[] = [];
  async send(input: { to: string; subject: string; html: string }): Promise<void> {
    this.sent.push(input);
  }
}

export class FakePaymentProvider implements PaymentProvider {
  private readonly payments = new Map<
    string,
    { status: PaymentStatus; internalRef: string; amount: number }
  >();
  private readonly byIdempotencyKey = new Map<string, string>();

  async createPayment(input: Parameters<PaymentProvider['createPayment']>[0]) {
    const existing = this.byIdempotencyKey.get(input.idempotencyKey);
    if (existing)
      return { providerRef: existing, instructions: 'Validez sur votre téléphone (simulation).' };
    const providerRef = `fake_${randomUUID()}`;
    this.payments.set(providerRef, {
      status: 'pending',
      internalRef: input.internalRef,
      amount: input.amount,
    });
    this.byIdempotencyKey.set(input.idempotencyKey, providerRef);
    return { providerRef, instructions: 'Validez sur votre téléphone (simulation).' };
  }

  /** Signature fictive : en-tête x-fake-signature = HMAC-SHA256 du corps brut (secret WEBHOOK_SECRET). */
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | undefined>,
  ): PaymentWebhookEvent | null {
    const given = Buffer.from(headers['x-fake-signature'] ?? '');
    const expected = Buffer.from(signFakeWebhook(rawBody));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    return JSON.parse(rawBody.toString('utf8')) as PaymentWebhookEvent;
  }

  async getStatus(providerRef: string): Promise<PaymentStatus> {
    return this.payments.get(providerRef)?.status ?? 'failed';
  }

  /** Aide de test : simule la décision du prestataire. */
  settle(providerRef: string, status: PaymentStatus): void {
    const p = this.payments.get(providerRef);
    if (p) p.status = status;
  }
}

export class FakeMediaStorageProvider implements MediaStorageProvider {
  readonly kind = 'local' as const;
  async createUploadSignature(input: { folder: string }) {
    return { folder: input.folder, timestamp: Math.floor(Date.now() / 1000), signature: 'fake' };
  }
  getUrl(publicId: string, opts: { width: number }): string {
    return `/fake-media/${publicId}?w=${opts.width}`;
  }
  async delete(): Promise<void> {
    /* rien à supprimer */
  }
}
