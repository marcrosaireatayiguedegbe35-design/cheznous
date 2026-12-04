import { Body, Controller, Get, Headers, Inject, Param, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../adapters/adapters';

import { Auth } from '../core/auth';
import { Listing, Order, Payment, Product, Promotion } from '../core/models';
import { cfg, fail, parse } from '../core/util';
import { BillingService } from './billing.service';

@Controller()
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  @Get('products') products() {
    return Product.find({ active: true }).sort({ price: 1 }).lean();
  }

  @Post('orders') @Auth() create(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({
        productCode: z.string(),
        targetType: z.enum(['listing', 'profile']),
        targetId: z.string(),
      }),
      body,
    );
    return this.billing.createOrder(req.user, b.productCode, b.targetType, b.targetId);
  }

  @Post('orders/:id/pay') @Auth() pay(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        method: z.enum(['mtn_momo', 'moov_money', 'celtiis_cash', 'card']),
        phone: z.string().optional(),
      }),
      body,
    );
    return this.billing.pay(req.user, id, b.method, b.phone);
  }

  @Get('payments/:id/status') @Auth() async status(@Req() req: any, @Param('id') id: string) {
    const p: any = await Payment.findById(id).lean();
    const o: any = p && (await Order.findById(p.orderId).lean());
    if (!p || String(o.userId) !== String(req.user._id)) fail(404, 'payment_not_found');
    return { status: p.status, orderStatus: o.status, expiresAt: p.expiresAt };
  }

  /** R2 : seule source de confirmation d'un paiement. Signature vérifiée sur le corps brut. */
  @Post('webhooks/payments/:provider') async webhook(
    @Req() req: any,
    @Headers() headers: Record<string, string>,
  ) {
    const raw: Buffer = req.rawBody ?? Buffer.from('');
    const event = this.provider.verifyWebhook(raw, headers);
    if (!event) fail(401, 'invalid_signature');
    const result = await this.billing.handleEvent(event!, JSON.parse(raw.toString('utf8')));
    return { result };
  }

  /** Développement uniquement : simule la décision du prestataire en passant par le même traitement signé. */
  @Post('dev/payments/:id/simulate') @Auth() async simulate(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status?: 'succeeded' | 'failed' },
  ) {
    if (cfg.isProd) fail(404, 'not_found');
    const p: any = await Payment.findById(id).lean();
    const o: any = p && (await Order.findById(p.orderId).lean());
    if (!p || String(o.userId) !== String(req.user._id)) fail(404, 'payment_not_found');
    const payload = {
      eventId: `evt_${p._id}_${body?.status ?? 'succeeded'}`,
      providerRef: p.providerRef,
      internalRef: p.internalRef,
      status: body?.status ?? 'succeeded',
      amount: p.amount,
    };
    return { result: await this.billing.handleEvent(payload as any, payload) };
  }

  @Get('me/orders') @Auth() async orders(@Req() req: any) {
    const orders: any[] = await Order.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
    const pays: any[] = await Payment.find({ orderId: { $in: orders.map((o) => o._id) } }).lean();
    return orders.map((o) => ({
      ...o,
      payments: pays
        .filter((p) => String(p.orderId) === String(o._id))
        .map((p) => ({ id: String(p._id), status: p.status, method: p.method })),
    }));
  }

  @Get('me/receipts/:orderId') @Auth() async receipt(
    @Req() req: any,
    @Param('orderId') id: string,
  ) {
    const o: any = await Order.findOne({
      _id: id,
      userId: req.user._id,
      status: { $in: ['paid', 'refunded'] },
    }).lean();
    if (!o) fail(404, 'receipt_not_found');
    const product: any = await Product.findById(o.productId).lean();
    return {
      number: o.receiptNumber,
      date: o.updatedAt,
      amount: o.amount,
      currency: o.currency,
      product: product?.name,
      order: o.ref,
      status: o.status,
    };
  }

  @Get('me/promotions') @Auth() async promotions(@Req() req: any) {
    const list: any[] = await Promotion.find({
      ownerId: req.user._id,
      status: { $ne: 'pending_payment' },
    })
      .sort({ createdAt: -1 })
      .lean();
    const prods: any[] = await Product.find({ _id: { $in: list.map((p) => p.productId) } }).lean();
    const order: any[] = await Order.find({ _id: { $in: list.map((p) => p.orderId) } }).lean();
    const listings: any[] = await Listing.find({
      _id: { $in: list.filter((p) => p.targetType === 'listing').map((p) => p.targetId) },
    }).lean();
    return list.map((p) => {
      const l = listings.find((x) => String(x._id) === String(p.targetId));
      const amount = order.find((o) => String(o._id) === String(p.orderId))?.amount ?? 0;
      const contacts = p.stats?.contacts ?? 0;
      return {
        id: String(p._id),
        product: prods.find((x) => String(x._id) === String(p.productId))?.name,
        targetType: p.targetType,
        listing: l && { ref: l.ref, title: l.title },
        status: p.status,
        startsAt: p.startsAt,
        endsAt: p.endsAt,
        remainingMs: p.remainingMs,
        stats: p.stats,
        costPerContact: contacts ? Math.round(amount / contacts) : null,
        before: p.baseline,
        during: l
          ? {
              views: (l.counters?.views ?? 0) - (p.baseline?.views ?? 0),
              contacts: (l.counters?.contacts ?? 0) - (p.baseline?.contacts ?? 0),
            }
          : undefined,
      };
    });
  }
}
