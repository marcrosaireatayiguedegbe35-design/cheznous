import { Inject, Injectable } from '@nestjs/common';
import mongoose from 'mongoose';
import {
  EMAIL_PROVIDER,
  PAYMENT_PROVIDER,
  type EmailProvider,
  type PaymentProvider,
  type PaymentWebhookEvent,
} from '../adapters/adapters';
import {
  Listing,
  LedgerEntry,
  Order,
  Payment,
  Product,
  Promotion,
  User,
  WebhookEvent,
} from '../core/models';
import { syncPromotions } from '../core/promotions';
import { audit, fail, nextSeq, notify, track } from '../core/util';
import { canBoost } from '@plateforme/shared';

export const ACCOUNTS = {
  clearing: 'asset:provider_clearing', // fonds en transit chez le prestataire de paiement
  revenue: (type: string) => `revenue:${type}`, // R1 : uniquement le prix des services de la plateforme
};

@Injectable()
export class BillingService {
  constructor(
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
  ) {}

  /** Création de commande : R17 vérifié avant tout paiement. */
  async createOrder(
    user: any,
    productCode: string,
    targetType: 'listing' | 'profile',
    targetId: string,
  ) {
    const product: any = await Product.findOne({ code: productCode, active: true });
    if (!product) fail(404, 'product_not_found');
    if ((product.type === 'boost_listing') !== (targetType === 'listing'))
      fail(400, 'product_target_mismatch');
    let tid: any;
    if (targetType === 'listing') {
      const l: any = await Listing.findById(targetId);
      if (!l || String(l.ownerId) !== String(user._id)) fail(404, 'listing_not_found');
      const ok = canBoost({
        status: l.status,
        expiresAt: l.expiresAt ?? new Date(0),
        ownerPhoneVerified: !!user.phoneVerifiedAt,
        openReports: l.openReports ?? 0,
      });
      if (!ok.ok) fail(422, 'not_boostable', { reason: ok.error });
      tid = l._id;
    } else {
      if (!user.profile?.kind) fail(422, 'profile_required');
      if (!user.phoneVerifiedAt) fail(422, 'not_boostable', { reason: 'not_verified' });
      tid = user._id;
    }
    const n = await nextSeq('order');
    const order: any = await Order.create({
      ref: `ORD-${String(n).padStart(6, '0')}`,
      userId: user._id,
      productId: product._id,
      productCode: product.code,
      productType: product.type,
      targetType,
      targetId: tid,
      amount: product.price,
      currency: product.currency,
    });
    const l: any = targetType === 'listing' ? await Listing.findById(tid).lean() : null;
    await Promotion.create({
      orderId: order._id,
      productId: product._id,
      productCode: product.code,
      ownerId: user._id,
      targetType,
      targetId: tid,
      durationMs: product.durationDays * 86_400_000,
      status: 'pending_payment',
      baseline: { views: l?.counters?.views ?? 0, contacts: l?.counters?.contacts ?? 0 },
    });
    return order;
  }

  async pay(user: any, orderId: string, method: any, phone?: string) {
    const order: any = await Order.findById(orderId);
    if (!order || String(order.userId) !== String(user._id)) fail(404, 'order_not_found');
    if (order.status !== 'pending') fail(409, 'order_not_payable', { status: order.status });
    const open: any = await Payment.findOne({
      orderId: order._id,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    });
    if (open)
      return {
        paymentId: String(open._id),
        expiresAt: open.expiresAt,
        instructions: 'Validez la transaction sur votre téléphone.',
      };
    const attempt = (await Payment.countDocuments({ orderId: order._id })) + 1;
    const internalRef = `PAY-${order.ref}-${attempt}`;
    const idempotencyKey = `${order.ref}:${attempt}`; // R3
    const res = await this.provider.createPayment({
      internalRef,
      idempotencyKey,
      amount: order.amount,
      currency: order.currency,
      method,
      customerPhone: phone,
    });
    const p: any = await Payment.create({
      orderId: order._id,
      provider: process.env.PAYMENT_PROVIDER ?? 'fake',
      internalRef,
      providerRef: res.providerRef,
      idempotencyKey,
      amount: order.amount,
      currency: order.currency,
      method,
      expiresAt: new Date(Date.now() + 15 * 60_000),
    });
    return {
      paymentId: String(p._id),
      expiresAt: p.expiresAt,
      instructions: res.instructions,
      redirectUrl: res.redirectUrl,
    };
  }

  /**
   * R2/R3/R4 : traitement d'un événement du prestataire (déjà authentifié par signature).
   * Transaction unique : événement, paiement, commande, écritures du ledger, promotion.
   * Idempotent : un même événement ou un paiement déjà traité n'active jamais deux fois le service.
   */
  async handleEvent(
    event: PaymentWebhookEvent,
    raw?: unknown,
  ): Promise<'processed' | 'duplicate' | 'noop' | 'unknown' | 'amount_mismatch'> {
    const session = await mongoose.startSession();
    let result: 'processed' | 'duplicate' | 'noop' | 'unknown' | 'amount_mismatch' = 'noop';
    let after: { orderId?: any; userId?: any; ok?: boolean } = {};
    try {
      await session.withTransaction(async () => {
        result = 'noop';
        if (await WebhookEvent.findOne({ eventId: event.eventId }).session(session)) {
          result = 'duplicate';
          return;
        }
        await WebhookEvent.create(
          [
            {
              provider: 'payment',
              eventId: event.eventId,
              payload: raw ?? event,
              processedAt: new Date(),
            },
          ],
          { session },
        );
        const pay: any = await Payment.findOne({ internalRef: event.internalRef }).session(session);
        if (!pay) {
          result = 'unknown';
          return;
        }
        if (pay.status !== 'pending') return; // déjà traité
        if (event.amount !== pay.amount) {
          result = 'amount_mismatch';
          return;
        }
        const order: any = await Order.findById(pay.orderId).session(session);
        if (event.status === 'failed') {
          pay.status = 'failed';
          await pay.save({ session });
          result = 'processed';
          after = { orderId: order._id, userId: order.userId, ok: false };
          return;
        }
        if (event.status !== 'succeeded') return;
        pay.status = 'succeeded';
        pay.providerRef = event.providerRef || pay.providerRef;
        await pay.save({ session });
        const receiptSeq = await nextSeq(`receipt:${'BJ'}`, session);
        order.status = 'paid';
        order.receiptNumber = `BJ-${new Date().getUTCFullYear()}-${String(receiptSeq).padStart(6, '0')}`;
        await order.save({ session });
        const txnId = `txn:${pay._id}`;
        await LedgerEntry.create(
          [
            {
              txnId,
              account: ACCOUNTS.clearing,
              debit: pay.amount,
              credit: 0,
              paymentId: pay._id,
              memo: `Encaissement ${order.ref}`,
            },
            {
              txnId,
              account: ACCOUNTS.revenue(order.productType),
              debit: 0,
              credit: pay.amount,
              paymentId: pay._id,
              memo: `Vente ${order.productCode}`,
            },
          ],
          { session, ordered: true },
        );
        const promo: any = await Promotion.findOne({ orderId: order._id }).session(session);
        if (promo) {
          const now = new Date();
          promo.startsAt = now;
          promo.endsAt = new Date(now.getTime() + promo.durationMs);
          promo.status = 'scheduled';
          await promo.save({ session });
        }
        result = 'processed';
        after = { orderId: order._id, userId: order.userId, ok: true };
      });
    } finally {
      await session.endSession();
    }
    if ((result as string) === 'processed') {
      if (after.ok) {
        await syncPromotions(); // activation si éligible (R17), sinon suspendue avec temps conservé
        const o: any = await Order.findById(after.orderId).lean();
        await notify(
          after.userId,
          'payment_succeeded',
          'Paiement confirmé',
          `Reçu ${o.receiptNumber}`,
          '/fr/tableau-de-bord',
        );
        const u: any = await User.findById(after.userId).lean();
        if (u?.email)
          await this.email.send({
            to: u.email,
            subject: `Reçu ${o.receiptNumber}`,
            html: `<p>Paiement de ${o.amount} ${o.currency} confirmé.</p>`,
          });
        await track('payment_succeeded', { userId: after.userId }, { order: o.ref });
        await track('promotion_purchased', { userId: after.userId }, { order: o.ref });
      } else {
        await notify(
          after.userId,
          'payment_failed',
          'Paiement échoué',
          'Vous pouvez réessayer.',
          '/fr/tableau-de-bord',
        );
        await track('payment_failed', { userId: after.userId });
      }
    }
    return result;
  }

  /** R4 : remboursement = écritures inverses, jamais de modification. */
  async refund(actor: any, paymentId: string, reason: string) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const pay: any = await Payment.findById(paymentId).session(session);
        if (!pay) fail(404, 'payment_not_found');
        if (pay.status !== 'succeeded') fail(409, 'payment_not_refundable');
        const order: any = await Order.findById(pay.orderId).session(session);
        const txnId = `refund:${pay._id}`;
        await LedgerEntry.create(
          [
            {
              txnId,
              account: ACCOUNTS.revenue(order.productType),
              debit: pay.amount,
              credit: 0,
              paymentId: pay._id,
              memo: `Remboursement ${order.ref}: ${reason}`,
            },
            {
              txnId,
              account: ACCOUNTS.clearing,
              debit: 0,
              credit: pay.amount,
              paymentId: pay._id,
              memo: `Remboursement ${order.ref}`,
            },
          ],
          { session, ordered: true },
        );
        pay.status = 'refunded';
        await pay.save({ session });
        order.status = 'refunded';
        await order.save({ session });
        await Promotion.updateOne({ orderId: order._id }, { status: 'cancelled' }, { session });
      });
    } finally {
      await session.endSession();
    }
    await audit(actor._id, 'payment:refund', 'payment', paymentId, undefined, { reason });
    return { ok: true };
  }

  /** Contrôle d'intégrité : chaque transaction équilibrée, chaque paiement réussi présent au ledger. */
  async reconcile() {
    const byTxn: any[] = await LedgerEntry.aggregate([
      { $group: { _id: '$txnId', debit: { $sum: '$debit' }, credit: { $sum: '$credit' } } },
    ]);
    const unbalanced = byTxn.filter((t) => t.debit !== t.credit).map((t) => t._id);
    const paid: any[] = await Payment.find({ status: { $in: ['succeeded', 'refunded'] } }).lean();
    const missing: string[] = [];
    const wrongAmount: string[] = [];
    for (const p of paid) {
      const t = byTxn.find((x) => x._id === `txn:${p._id}`);
      if (!t) missing.push(p.internalRef);
      else if (t.debit !== p.amount) wrongAmount.push(p.internalRef);
    }
    const totals: any[] = await LedgerEntry.aggregate([
      { $group: { _id: null, debit: { $sum: '$debit' }, credit: { $sum: '$credit' } } },
    ]);
    return {
      ok:
        !unbalanced.length &&
        !missing.length &&
        !wrongAmount.length &&
        (totals[0]?.debit ?? 0) === (totals[0]?.credit ?? 0),
      unbalanced,
      missing,
      wrongAmount,
      totals: totals[0] ?? { debit: 0, credit: 0 },
      providerCheck:
        'non implémenté : à brancher sur le relevé de transactions du prestataire réel',
    };
  }
}
