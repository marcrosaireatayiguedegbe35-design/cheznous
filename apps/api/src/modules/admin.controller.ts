import { Body, Controller, Get, Header, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { z } from 'zod';
import { STAFF_PERMISSIONS, Auth, publicUser } from '../core/auth';
import {
  AnalyticsEvent,
  AuditLog,
  FraudSignal,
  LedgerEntry,
  Listing,
  Neighborhood,
  Notification,
  Order,
  Page,
  Payment,
  Product,
  Promotion,
  Report,
  Sanction,
  Session,
  StayRequest,
  SupportRequest,
  User,
} from '../core/models';
import { syncPromotions } from '../core/promotions';
import { audit, fail, notify, parse, rules, slugify } from '../core/util';
import { BillingService } from './billing.service';
import { JobsService } from './jobs.service';
import { ListingsService } from './listings.service';
import { REPORT_SEVERITY, TrustService } from './trust.service';

const csv = (rows: Record<string, any>[]) => {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]!);
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
};

@Controller('admin')
export class AdminController {
  constructor(
    private readonly trust: TrustService,
    private readonly billing: BillingService,
    private readonly jobs: JobsService,
    private readonly listings: ListingsService,
  ) {}

  @Get('dashboard') @Auth('staff', 'dashboard') async dashboard() {
    const now = new Date();
    const active = { status: 'published', expiresAt: { $gt: now } };
    const [published, users, contacts, openReports, pending, searches, views, rentedReports] =
      await Promise.all([
        Listing.countDocuments(active),
        User.countDocuments({ status: 'active' }),
        AnalyticsEvent.countDocuments({
          type: { $in: ['contact_whatsapp_clicked', 'phone_revealed'] },
        }),
        Report.countDocuments({ status: 'open' }),
        Listing.countDocuments({ status: 'pending_review' }),
        AnalyticsEvent.countDocuments({ type: 'search_performed' }),
        AnalyticsEvent.countDocuments({ type: 'listing_viewed' }),
        Report.countDocuments({ reason: 'already_rented' }),
      ]);
    const fresh = await Listing.countDocuments({
      ...active,
      lastConfirmedAt: { $gt: new Date(Date.now() - 14 * 86_400_000) },
    });
    const verified = await Listing.countDocuments({ ...active, verificationLevel: { $gte: 2 } });
    const byNb = await Listing.aggregate([
      { $match: active },
      { $group: { _id: '$neighborhoodSlug', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 10 },
    ]);
    const revenue = await LedgerEntry.aggregate([
      { $match: { account: /^revenue:/ } },
      { $group: { _id: '$account', credit: { $sum: '$credit' }, debit: { $sum: '$debit' } } },
    ]);
    const payers = await Order.distinct('userId', { status: 'paid' });
    const share = await AnalyticsEvent.countDocuments({ type: 'share_link_clicked' });
    const reportTotal = await Report.countDocuments();
    return {
      supply: {
        published,
        freshPct: published ? Math.round((fresh / published) * 100) : 0,
        verifiedPct: published ? Math.round((verified / published) * 100) : 0,
        byNeighborhood: byNb,
      },
      demand: {
        users,
        searches,
        views,
        contacts,
        contactRatePct: views ? Math.round((contacts / views) * 100) : 0,
      },
      quality: {
        openReports,
        pendingReview: pending,
        reportRatePct: published ? Math.round((reportTotal / published) * 100) : 0,
        rentedReports,
      },
      revenue: {
        byProduct: revenue.map((r) => ({ account: r._id, net: r.credit - r.debit })),
        payingAdvertisers: payers.length,
      },
      acquisition: { shareClicks: share },
    };
  }

  // ---------- utilisateurs ----------
  @Get('users') @Auth('staff', 'users:read') async users(
    @Query('q') q?: string,
    @Query('page') page = '1',
  ) {
    const f: any = q
      ? {
          $or: [
            { phone: new RegExp(q.replace(/[^\w+ ]/g, ''), 'i') },
            { name: new RegExp(q.replace(/[^\w ]/g, ''), 'i') },
          ],
        }
      : {};
    const list = await User.find(f)
      .sort({ createdAt: -1 })
      .skip((Number(page) - 1) * 30)
      .limit(30)
      .lean();
    return list.map(publicUser);
  }
  @Get('users/:id') @Auth('staff', 'users:read') async user(@Param('id') id: string) {
    const u: any = await User.findById(id).lean();
    if (!u) fail(404, 'user_not_found');
    return {
      user: { ...publicUser(u), identity: u.identity, createdAt: u.createdAt },
      listings: await Listing.find({ ownerId: id }).select('ref title status').lean(),
      sanctions: await Sanction.find({ userId: id }).lean(),
      signals: await FraudSignal.find({ userId: id }).lean(),
    };
  }
  @Post('users/:id/sanction') @Auth('staff', 'sanction') sanction(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        type: z.enum(['warning', 'hide_listings', 'suspend', 'ban']),
        reason: z.string().min(3),
        days: z.number().int().positive().optional(),
      }),
      body,
    );
    return this.trust.sanction(r.user, id, b.type, b.reason, b.days);
  }
  /** Niveau 2 : seules les données minimales sont enregistrées (R10). */
  @Post('users/:id/identity') @Auth('staff', 'verification') async identity(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        result: z.enum(['verified', 'rejected']),
        docType: z.string().min(2).max(40),
        last4: z.string().length(4),
      }),
      body,
    );
    const u: any = await User.findById(id);
    if (!u) fail(404, 'user_not_found');
    if (b.result === 'verified') {
      u.identity = {
        ...(u.identity?.toObject?.() ?? {}),
        verifiedAt: new Date(),
        docType: b.docType,
        last4: b.last4,
        verifiedBy: r.user._id,
      };
      await Listing.updateMany({ ownerId: u._id }, { verificationLevel: 2 });
    } else {
      u.identity = { requestedAt: undefined };
    }
    await u.save();
    await notify(
      u._id,
      'verification',
      b.result === 'verified' ? 'Identité vérifiée' : 'Vérification refusée',
    );
    await audit(r.user._id, `identity:${b.result}`, 'user', u._id, undefined, {
      docType: b.docType,
      last4: b.last4,
    });
    return { ok: true };
  }
  @Post('users/:id/staff-role') @Auth('staff', '*') async staffRole(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        role: z
          .enum(['super_admin', 'moderator', 'support', 'finance', 'content_editor'])
          .nullable(),
      }),
      body,
    );
    const before = await User.findById(id).lean();
    await User.updateOne(
      { _id: id },
      b.role ? { staffRole: b.role } : { $unset: { staffRole: 1 } },
    );
    await audit(r.user._id, 'staff_role', 'user', id, { role: (before as any)?.staffRole }, b);
    return { ok: true, permissions: b.role ? STAFF_PERMISSIONS[b.role] : [] };
  }

  // ---------- annonces et modération ----------
  @Get('listings') @Auth('staff', 'listings:read') async listingsList(
    @Query() q: Record<string, string>,
  ) {
    const f: any = {};
    if (q.status) f.status = q.status;
    if (q.q)
      f.$or = [
        { ref: new RegExp(q.q.replace(/[^\w-]/g, ''), 'i') },
        { title: new RegExp(q.q.replace(/[^\w ]/g, ''), 'i') },
      ];
    const list: any[] = await Listing.find(f)
      .sort({ createdAt: -1 })
      .skip((Number(q.page ?? 1) - 1) * 30)
      .limit(30)
      .lean();
    return list.map((l) => ({
      ...this.listings.card(l),
      createdAt: l.createdAt,
      status: l.status,
      openReports: l.openReports,
      ownerId: String(l.ownerId),
    }));
  }
  /** Fiche complète d'une annonce pour le back-office : photos, description, propriétaire, signaux, signalements, historique. */
  @Get('listings/:id') @Auth('staff', 'listings:read') async listingDetail(
    @Param('id') id: string,
  ) {
    const l: any = /^[a-f0-9]{24}$/.test(id)
      ? await Listing.findById(id).lean()
      : await Listing.findOne({ ref: id }).lean();
    if (!l) fail(404, 'listing_not_found');
    const [owner, signals, reports, ownerListings, stayRequests]: [
      any,
      any[],
      any[],
      number,
      number,
    ] = await Promise.all([
      User.findById(l.ownerId).lean(),
      FraudSignal.find({ listingId: l._id }).sort({ createdAt: -1 }).lean(),
      Report.find({ listingId: l._id }).sort({ createdAt: -1 }).lean(),
      Listing.countDocuments({ ownerId: l.ownerId, status: { $ne: 'removed' } }),
      StayRequest.countDocuments({ listingId: l._id }),
    ]);
    const authors: any[] = await User.find({
      _id: { $in: reports.map((r) => r.authorId).filter(Boolean) },
    })
      .select('name phone')
      .lean();
    const nb: any = await Neighborhood.findOne({ slug: l.neighborhoodSlug }).lean();
    const c = l.exactLocation?.coordinates;
    const pc = l.publicLocation?.coordinates;
    return {
      id: String(l._id),
      ref: l.ref,
      status: l.status,
      title: l.title,
      description: l.description,
      category: l.category,
      propertyType: l.propertyType,
      price: l.price,
      period: l.period,
      advanceMonths: l.advanceMonths,
      fees: l.fees,
      neighborhood: nb ? { slug: nb.slug, name: nb.name } : { slug: l.neighborhoodSlug },
      city: l.city,
      landmark: l.landmark,
      revealAddress: !!l.revealAddress,
      address: l.address, // privé : visible du personnel uniquement
      exactLocation: c && { lat: c[1], lng: c[0] }, // privé
      publicLocation: pc && { lat: pc[1], lng: pc[0] },
      availableFrom: l.availableFrom,
      attributes: l.attributes ?? {},
      coliving: l.coliving,
      stay: l.stay && {
        rates: l.stay.rates,
        maxGuests: l.stay.maxGuests,
        blockedDates: l.stay.blockedDates ?? [],
        booked: l.stay.bookedParts ?? [],
      },
      photos: (l.photos ?? []).map((p: any) => ({
        url: p.url,
        thumbUrl: p.thumbUrl,
        hash: p.hash,
      })),
      verificationLevel: l.verificationLevel,
      rejectedReason: l.rejectedReason,
      createdAt: l.createdAt,
      publishedAt: l.publishedAt,
      lastConfirmedAt: l.lastConfirmedAt,
      expiresAt: l.expiresAt,
      counters: l.counters,
      openReports: l.openReports ?? 0,
      history: l.history ?? [],
      stayRequests,
      owner: owner && {
        id: String(owner._id),
        name: owner.name,
        phone: owner.phone,
        email: owner.email,
        status: owner.status,
        profile: owner.profile,
        createdAt: owner.createdAt,
        phoneVerified: !!owner.phoneVerifiedAt,
        identityVerifiedAt: owner.identity?.verifiedAt,
        listingsCount: ownerListings,
      },
      signals: signals.map((s) => ({
        type: s.type,
        score: s.score,
        details: s.details,
        createdAt: s.createdAt,
      })),
      reports: reports.map((r) => {
        const a = authors.find((x) => String(x._id) === String(r.authorId));
        return {
          id: String(r._id),
          reason: r.reason,
          detail: r.detail,
          status: r.status,
          decision: r.decision,
          createdAt: r.createdAt,
          author: a ? `${a.name} (${a.phone})` : 'Anonyme',
        };
      }),
    };
  }

  @Post('listings/bulk') @Auth('staff', 'listings') async bulk(
    @Req() r: any,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        ids: z.array(z.string()).min(1).max(100),
        action: z.enum(['hide', 'remove', 'approve']),
      }),
      body,
    );
    const to = { hide: 'hidden', remove: 'removed', approve: 'published' }[b.action];
    let n = 0;
    for (const id of b.ids) {
      const l: any = await Listing.findById(id);
      if (!l) continue;
      if (to === 'published') {
        if (l.status !== 'pending_review') continue;
        this.listings.markPublished(l);
      }
      this.listings.transition(l, to, String(r.user._id), `bulk:${b.action}`);
      await l.save();
      n++;
    }
    await audit(r.user._id, `listings:bulk:${b.action}`, 'listing', b.ids.join(','), undefined, {
      n,
    });
    await syncPromotions();
    return { updated: n };
  }
  @Post('listings/:id/review') @Auth('staff', 'moderation') async review(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({ action: z.enum(['approve', 'reject']), reason: z.string().optional() }),
      body,
    );
    const l: any = await Listing.findById(id);
    if (!l || l.status !== 'pending_review') fail(409, 'not_pending');
    if (b.action === 'approve') {
      this.listings.markPublished(l);
      this.listings.transition(l, 'published', String(r.user._id), 'approved');
    } else {
      l.rejectedReason = b.reason ?? 'Non conforme';
      this.listings.transition(l, 'rejected', String(r.user._id), b.reason);
    }
    await l.save();
    await notify(
      l.ownerId,
      'moderation',
      b.action === 'approve' ? 'Annonce publiée' : 'Annonce refusée',
      b.reason ?? l.title,
      '/fr/tableau-de-bord',
    );
    await audit(r.user._id, `listing:${b.action}`, 'listing', l._id, undefined, {
      reason: b.reason,
    });
    return { ok: true };
  }
  /** File priorisée : gravité × nombre de signalements, nouvel annonceur, signaux de fraude. */
  @Get('moderation/queue') @Auth('staff', 'moderation') async queue() {
    const items: any[] = [];
    const pending: any[] = await Listing.find({ status: 'pending_review' }).lean();
    for (const l of pending) {
      const signals: any[] = await FraudSignal.find({ listingId: l._id }).lean();
      const owner: any = await User.findById(l.ownerId).lean();
      const isNew = Date.now() - new Date(owner?.createdAt).getTime() < 7 * 86_400_000;
      items.push({
        kind: 'listing',
        id: String(l._id),
        listingId: String(l._id),
        thumb: l.photos?.[0]?.thumbUrl ?? l.photos?.[0]?.url,
        price: l.price,
        period: l.period,
        excerpt: (l.description ?? '').slice(0, 220),
        ownerName: owner?.name,
        photoCount: l.photos?.length ?? 0,
        ref: l.ref,
        title: l.title,
        priority: 10 + signals.reduce((a, s) => a + (s.score ?? 0), 0) + (isNew ? 10 : 0),
        signals: signals.map((s) => s.type),
      });
    }
    const open: any[] = await Report.find({ status: 'open' }).lean();
    const byListing = new Map<string, any[]>();
    for (const r of open)
      byListing.set(String(r.listingId), [...(byListing.get(String(r.listingId)) ?? []), r]);
    for (const r of open) {
      const l: any = await Listing.findById(r.listingId).lean();
      const owner: any = l && (await User.findById(l.ownerId).lean());
      const isNew = owner && Date.now() - new Date(owner.createdAt).getTime() < 7 * 86_400_000;
      items.push({
        kind: 'report',
        id: String(r._id),
        listingId: String(r.listingId),
        thumb: l?.photos?.[0]?.thumbUrl ?? l?.photos?.[0]?.url,
        price: l?.price,
        period: l?.period,
        excerpt: (l?.description ?? '').slice(0, 220),
        ownerName: owner?.name,
        ref: l?.ref,
        title: l?.title,
        reason: r.reason,
        detail: r.detail,
        priority:
          (REPORT_SEVERITY[r.reason] ?? 5) * byListing.get(String(r.listingId))!.length +
          (isNew ? 10 : 0),
        createdAt: r.createdAt,
      });
    }
    return items.sort((a, b) => b.priority - a.priority);
  }
  @Post('reports/:id/decide') @Auth('staff', 'moderation') decide(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        decision: z.enum(['dismiss', 'hide_listing', 'warn', 'suspend_user', 'ban_user']),
        note: z.string().optional(),
        days: z.number().int().positive().optional(),
      }),
      body,
    );
    return this.trust.decideReport(r.user, id, b.decision, b.note, b.days);
  }
  @Get('fraud-signals') @Auth('staff', 'moderation') signals() {
    return FraudSignal.find().sort({ createdAt: -1 }).limit(100).lean();
  }

  // ---------- catalogue, géo, règles ----------
  @Get('rules') @Auth('staff', 'dashboard') rulesList() {
    return rules;
  }
  @Post('geo/neighborhoods') @Auth('staff', 'geo') async addNb(
    @Req() r: any,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        name: z.string().min(2),
        city: z.string().min(2),
        cityCode: z.string().min(2).max(4),
        aliases: z.array(z.string()).default([]),
        lat: z.number(),
        lng: z.number(),
        description: z.string().optional(),
      }),
      body,
    );
    const nb = await Neighborhood.create({
      ...b,
      slug: slugify(b.name),
      citySlug: slugify(b.city),
      center: { type: 'Point', coordinates: [b.lng, b.lat] },
    });
    await audit(r.user._id, 'geo:create', 'neighborhood', nb._id, undefined, b);
    return nb;
  }

  // ---------- produits et finance ----------
  @Get('products') @Auth('staff', 'finance') allProducts() {
    return Product.find().sort({ price: 1 }).lean();
  }
  @Post('products') @Auth('staff', 'finance') async addProduct(
    @Req() r: any,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        code: z.string().min(3),
        type: z.enum(['boost_listing', 'boost_profile']),
        name: z.string(),
        description: z.string().optional(),
        price: z.number().int().positive(),
        durationDays: z.number().int().positive(),
        active: z.boolean().default(true),
      }),
      body,
    );
    const p = await Product.create(b);
    await audit(r.user._id, 'product:create', 'product', p._id, undefined, b);
    return p;
  }
  @Patch('products/:id') @Auth('staff', 'finance') async setProduct(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        name: z.string().optional(),
        price: z.number().int().positive().optional(),
        durationDays: z.number().int().positive().optional(),
        active: z.boolean().optional(),
      }),
      body,
    );
    const before = await Product.findById(id).lean();
    const p = await Product.findByIdAndUpdate(id, b, { new: true });
    await audit(r.user._id, 'product:update', 'product', id, before, b);
    return p;
  }
  @Get('payments') @Auth('staff', 'finance') async payments() {
    const p: any[] = await Payment.find().sort({ createdAt: -1 }).limit(200).lean();
    const orders: any[] = await Order.find({ _id: { $in: p.map((x) => x.orderId) } }).lean();
    return p.map((x) => ({ ...x, order: orders.find((o) => String(o._id) === String(x.orderId)) }));
  }
  @Get('ledger') @Auth('staff', 'finance') ledger() {
    return LedgerEntry.find().sort({ createdAt: -1 }).limit(500).lean();
  }
  @Get('reconciliation') @Auth('staff', 'finance') reconcile() {
    return this.billing.reconcile();
  }
  @Post('payments/:id/refund') @Auth('staff', 'finance') refund(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(z.object({ reason: z.string().min(3) }), body);
    return this.billing.refund(r.user, id, b.reason);
  }
  @Get('exports/payments.csv')
  @Auth('staff', 'finance')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportPayments() {
    const p: any[] = await Payment.find().sort({ createdAt: -1 }).lean();
    return csv(
      p.map((x) => ({
        ref: x.internalRef,
        provider: x.provider,
        method: x.method,
        amount: x.amount,
        currency: x.currency,
        status: x.status,
        createdAt: x.createdAt?.toISOString?.(),
      })),
    );
  }
  @Get('exports/ledger.csv')
  @Auth('staff', 'finance')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportLedger() {
    const e: any[] = await LedgerEntry.find().sort({ createdAt: 1 }).lean();
    return csv(
      e.map((x) => ({
        txn: x.txnId,
        account: x.account,
        debit: x.debit,
        credit: x.credit,
        memo: x.memo,
        at: x.createdAt?.toISOString?.(),
      })),
    );
  }
  @Get('promotions') @Auth('staff', 'finance') promotions() {
    return Promotion.find().sort({ createdAt: -1 }).limit(200).lean();
  }

  // ---------- contenu, notifications, audit, jobs ----------
  @Get('pages') @Auth('staff', 'content') pages() {
    return Page.find().sort({ slug: 1 }).lean();
  }
  @Put('pages/:slug') @Auth('staff', 'content') async setPage(
    @Req() r: any,
    @Param('slug') slug: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({ title: z.string().min(2), body: z.string(), kind: z.string().default('page') }),
      body,
    );
    const prev: any = await Page.findOne({ slug }).lean();
    const p = await Page.findOneAndUpdate(
      { slug },
      { ...b, slug, version: (prev?.version ?? 0) + 1 },
      { upsert: true, new: true },
    );
    await audit(
      r.user._id,
      'page:update',
      'page',
      slug,
      prev && { title: prev.title, version: prev.version },
      { title: b.title },
    );
    return p;
  }
  // ---------- support ----------
  @Get('support') @Auth('staff', 'users:read') async supportList() {
    const list: any[] = await SupportRequest.find()
      .sort({ status: -1, createdAt: -1 })
      .limit(200)
      .lean();
    const users: any[] = await User.find({ _id: { $in: list.map((x) => x.userId) } })
      .select('name phone')
      .lean();
    return list.map((x) => {
      const u = users.find((y) => String(y._id) === String(x.userId));
      return {
        id: String(x._id),
        subject: x.subject,
        message: x.message,
        status: x.status,
        createdAt: x.createdAt,
        user: u && { id: String(u._id), name: u.name, phone: u.phone },
      };
    });
  }
  @Post('support/:id/resolve') @Auth('staff', 'users') async supportResolve(
    @Req() r: any,
    @Param('id') id: string,
  ) {
    await SupportRequest.updateOne(
      { _id: id },
      { status: 'resolved', resolvedBy: r.user._id, resolvedAt: new Date() },
    );
    await audit(r.user._id, 'support:resolve', 'support', id);
    return { ok: true };
  }

  @Post('notifications/broadcast') @Auth('staff', 'users') async broadcast(
    @Req() r: any,
    @Body() body: unknown,
  ) {
    const b = parse(z.object({ title: z.string().min(2), body: z.string().default('') }), body);
    const users = await User.find({ status: 'active' }).select('_id').lean();
    await Notification.insertMany(
      users.map((u: any) => ({ userId: u._id, type: 'broadcast', title: b.title, body: b.body })),
    );
    await audit(r.user._id, 'broadcast', 'notification', '-', undefined, b);
    return { sent: users.length };
  }
  @Get('audit') @Auth('staff', '*') auditLog() {
    return AuditLog.find().sort({ at: -1 }).limit(200).lean();
  }
  @Post('jobs/run') @Auth('staff', '*') run() {
    return this.jobs.runAll();
  }
  @Get('sessions-count') @Auth('staff', '*') async sessionsCount() {
    return { sessions: await Session.countDocuments() };
  }
}
