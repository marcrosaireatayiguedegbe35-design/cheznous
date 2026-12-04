import { randomUUID } from 'node:crypto';
import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { expandDates } from '@plateforme/shared';
import { z } from 'zod';
import { Auth } from '../core/auth';
import {
  Favorite,
  Lead,
  Listing,
  Notification,
  Promotion,
  Report,
  SavedSearch,
  User,
  VisitRequest,
} from '../core/models';
import { syncPromotions } from '../core/promotions';
import { cfg, fail, notify, parse, rateLimit, rule, track } from '../core/util';
import { ListingsService } from './listings.service';

function anonId(req: any, res: any): string {
  const m = /(?:^|;\s*)aid=([^;]+)/.exec(req.headers.cookie ?? '');
  if (m) return m[1]!;
  const id = randomUUID();
  res.cookie('aid', id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.isProd,
    maxAge: 365 * 86_400_000,
    path: '/',
  });
  return id;
}

async function findListing(idOrRef: string): Promise<any> {
  const l: any = /^[a-f0-9]{24}$/.test(idOrRef)
    ? await Listing.findById(idOrRef)
    : await Listing.findOne({ ref: idOrRef });
  if (!l || l.status !== 'published') fail(404, 'listing_not_found');
  return l;
}

async function recordLead(
  l: any,
  channel: 'whatsapp' | 'phone' | 'visit' | 'map',
  who: { userId?: any; anonId?: string },
  source: string,
) {
  await Lead.create({ listingId: l._id, channel, userId: who.userId, anonId: who.anonId, source });
  await Listing.updateOne({ _id: l._id }, { $inc: { 'counters.contacts': 1 } });
  await Promotion.updateMany(
    {
      status: 'active',
      $or: [
        { targetType: 'listing', targetId: l._id },
        { targetType: 'profile', ownerId: l.ownerId },
      ],
    },
    { $inc: { 'stats.contacts': 1 } },
  );
  await track(
    channel === 'whatsapp'
      ? 'contact_whatsapp_clicked'
      : channel === 'phone'
        ? 'phone_revealed'
        : 'visit_requested',
    who,
    {
      ref: l.ref,
      source,
    },
  );
}

@Controller()
export class LeadsController {
  /** R22 : redirection interne tracée vers wa.me, avec message prérempli contenant la référence. */
  @Get('c/:id/whatsapp') @Auth('optional') async whatsapp(
    @Param('id') id: string,
    @Query('src') src: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Req() req: any,
    @Res() res: any,
  ) {
    const l = await findListing(id);
    const owner: any = await User.findById(l.ownerId).lean();
    if (!owner) fail(404, 'listing_not_found');
    await recordLead(
      l,
      'whatsapp',
      { userId: req.user?._id, anonId: anonId(req, res) },
      src ?? 'site',
    );
    const when = from && to && expandDates(from, to) ? ` pour la période du ${from} au ${to}` : '';
    const text = `Bonjour, je suis intéressé(e) par l'annonce ${l.ref} : ${l.title}${when}. Est-elle toujours disponible ?`;
    res.redirect(
      302,
      `https://wa.me/${owner.phone.replace('+', '')}?text=${encodeURIComponent(text)}`,
    );
  }

  /** R21 + R23 : numéro révélé au clic, comptabilisé, limité par jour ; captcha pour les anonymes au-delà d'un seuil. */
  @Post('listings/:id/reveal-phone') @Auth('optional') async reveal(
    @Param('id') id: string,
    @Body() body: { captchaToken?: string } | undefined,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const l = await findListing(id);
    const aid = anonId(req, res);
    const since = new Date(Date.now() - 86_400_000);
    const who = req.user ? { userId: req.user._id } : { anonId: aid };
    const count = await Lead.countDocuments({
      channel: 'phone',
      ...who,
      createdAt: { $gt: since },
    });
    if (count >= rule<number>('phone_reveal_daily_limit')) fail(429, 'reveal_limit_reached');
    if (!req.user && count >= rule<number>('phone_reveal_captcha_threshold')) {
      // CaptchaProvider : implémentation fictive (jeton « dev-ok »), à remplacer par un prestataire réel.
      if (body?.captchaToken !== 'dev-ok') fail(428, 'captcha_required');
    }
    const owner: any = await User.findById(l.ownerId).lean();
    await recordLead(l, 'phone', { ...who, anonId: aid }, 'site');
    return { phone: owner.phone, address: l.revealAddress ? l.address : undefined };
  }

  @Post('listings/:id/visit-requests') @Auth() async visit(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        slots: z.array(z.string().datetime()).min(1).max(3),
        message: z.string().max(500).optional(),
      }),
      body,
    );
    const l = await findListing(id);
    if (String(l.ownerId) === String(req.user._id)) fail(400, 'own_listing');
    if (b.slots.some((s) => new Date(s) < new Date())) fail(400, 'slot_in_past');
    const v = await VisitRequest.create({
      listingId: l._id,
      ownerId: l.ownerId,
      requesterId: req.user._id,
      slots: b.slots.map((s) => new Date(s)),
      message: b.message,
    });
    await recordLead(l, 'visit', { userId: req.user._id }, 'site');
    await notify(
      l.ownerId,
      'visit_requested',
      'Nouvelle demande de visite',
      l.title,
      '/fr/tableau-de-bord',
    );
    return v;
  }

  @Patch('visit-requests/:id') @Auth() async answerVisit(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        action: z.enum(['accept', 'decline', 'counter']),
        slot: z.string().datetime().optional(),
      }),
      body,
    );
    const v: any = await VisitRequest.findById(id);
    if (!v || String(v.ownerId) !== String(req.user._id)) fail(404, 'not_found');
    if (b.action === 'accept') {
      v.status = 'accepted';
      v.chosenSlot = b.slot ? new Date(b.slot) : v.slots[0];
    } else if (b.action === 'counter') {
      if (!b.slot) fail(400, 'slot_required');
      v.status = 'countered';
      v.counterSlot = new Date(b.slot!);
    } else v.status = 'declined';
    await v.save();
    await notify(
      v.requesterId,
      'visit_answered',
      `Votre demande de visite : ${v.status}`,
      '',
      '/fr/demandes',
    );
    return v;
  }

  @Get('me/visit-requests') @Auth() async myVisits(@Req() req: any) {
    const [sent, received] = await Promise.all([
      VisitRequest.find({ requesterId: req.user._id }).sort({ createdAt: -1 }).lean(),
      VisitRequest.find({ ownerId: req.user._id }).sort({ createdAt: -1 }).lean(),
    ]);
    return { sent, received };
  }

  /** Relance J+3 : « avez-vous pu visiter ? l'annonce était-elle exacte ? » */
  @Post('followups/:leadId/answer') @Auth() async followup(
    @Param('leadId') id: string,
    @Req() req: any,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        answer: z.enum(['visited_accurate', 'visited_inaccurate', 'rented', 'suspected_scam']),
      }),
      body,
    );
    const lead: any = await Lead.findOne({ _id: id, userId: req.user._id });
    if (!lead) fail(404, 'not_found');
    lead.followupAnswer = b.answer;
    await lead.save();
    if (b.answer === 'suspected_scam' || b.answer === 'visited_inaccurate') {
      await Report.create({
        listingId: lead.listingId,
        reason: b.answer === 'suspected_scam' ? 'scam' : 'misleading_price',
        detail: `Retour après contact : ${b.answer}`,
        authorId: req.user._id,
      });
      await Listing.updateOne({ _id: lead.listingId }, { $inc: { openReports: 1 } });
      await syncPromotions();
    }
    if (b.answer === 'rented') {
      await Report.create({
        listingId: lead.listingId,
        reason: 'already_rented',
        authorId: req.user._id,
      });
      await Listing.updateOne({ _id: lead.listingId }, { $inc: { openReports: 1 } });
    }
    return { ok: true };
  }
}

@Controller()
export class EngagementController {
  constructor(private readonly listings: ListingsService) {}

  @Get('favorites') @Auth() async favorites(@Req() req: any) {
    const favs: any[] = await Favorite.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    const ls: any[] = await Listing.find({ _id: { $in: favs.map((f) => f.listingId) } }).lean();
    return ls.map((l) => ({ ...this.listings.card(l), status: l.status }));
  }
  @Post('favorites') @Auth() async addFav(@Req() req: any, @Body() body: unknown) {
    const b = parse(z.object({ listingId: z.string() }), body);
    const l = await findListing(b.listingId);
    const r = await Favorite.updateOne(
      { userId: req.user._id, listingId: l._id },
      {},
      { upsert: true },
    );
    if (r.upsertedCount) {
      await Listing.updateOne({ _id: l._id }, { $inc: { 'counters.favorites': 1 } });
      await track('favorite_added', { userId: req.user._id }, { ref: l.ref });
    }
    return { ok: true };
  }
  @Delete('favorites/:listingId') @Auth() async delFav(
    @Req() req: any,
    @Param('listingId') id: string,
  ) {
    const r = await Favorite.deleteOne({ userId: req.user._id, listingId: id });
    if (r.deletedCount)
      await Listing.updateOne({ _id: id }, { $inc: { 'counters.favorites': -1 } });
    return { ok: true };
  }
  /** Fusion des favoris locaux (visiteur) à la connexion. */
  @Post('favorites/merge') @Auth() async merge(@Req() req: any, @Body() body: unknown) {
    const b = parse(z.object({ listingIds: z.array(z.string()).max(100) }), body);
    for (const id of b.listingIds) {
      const l: any = /^[a-f0-9]{24}$/.test(id)
        ? await Listing.findById(id)
        : await Listing.findOne({ ref: id });
      if (l && l.status === 'published') {
        const r = await Favorite.updateOne(
          { userId: req.user._id, listingId: l._id },
          {},
          { upsert: true },
        );
        if (r.upsertedCount)
          await Listing.updateOne({ _id: l._id }, { $inc: { 'counters.favorites': 1 } });
      }
    }
    return { ok: true };
  }

  @Get('saved-searches') @Auth() saved(@Req() req: any) {
    return SavedSearch.find({ userId: req.user._id }).lean();
  }
  @Post('saved-searches') @Auth() async addSaved(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({
        criteria: z.record(z.any()),
        frequency: z.enum(['instant', 'daily', 'weekly']).default('daily'),
        channel: z.enum(['internal', 'email', 'whatsapp']).default('internal'),
      }),
      body,
    );
    if ((await SavedSearch.countDocuments({ userId: req.user._id })) >= 20)
      fail(409, 'too_many_saved_searches');
    const s = await SavedSearch.create({ ...b, userId: req.user._id, lastSentAt: new Date() });
    await track('alert_created', { userId: req.user._id });
    return s;
  }
  @Delete('saved-searches/:id') @Auth() async delSaved(@Req() req: any, @Param('id') id: string) {
    await SavedSearch.deleteOne({ _id: id, userId: req.user._id });
    return { ok: true };
  }

  @Get('notifications') @Auth() async notifs(@Req() req: any) {
    const items = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return { items, unread: items.filter((n: any) => !n.readAt).length };
  }
  @Patch('notifications/:id/read') @Auth() async read(@Req() req: any, @Param('id') id: string) {
    await Notification.updateOne({ _id: id, userId: req.user._id }, { readAt: new Date() });
    return { ok: true };
  }
  @Post('notifications/read-all') @Auth() async readAll(@Req() req: any) {
    await Notification.updateMany({ userId: req.user._id, readAt: null }, { readAt: new Date() });
    return { ok: true };
  }

  @Get('me/contacts') @Auth() async myContacts(@Req() req: any) {
    const leads: any[] = await Lead.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const ls: any[] = await Listing.find({ _id: { $in: leads.map((l) => l.listingId) } }).lean();
    return leads.map((x) => ({
      id: String(x._id),
      channel: x.channel,
      at: x.createdAt,
      followupAnswer: x.followupAnswer,
      followupSent: !!x.followupSentAt,
      listing:
        ls.find((l) => String(l._id) === String(x.listingId)) &&
        this.listings.card(ls.find((l) => String(l._id) === String(x.listingId))),
    }));
  }

  /** Événements du navigateur (liste blanche) pour les indicateurs. */
  @Post('events') @Auth('optional') async event(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({
        type: z.enum(['search_performed', 'share_generated']),
        props: z.record(z.any()).optional(),
      }),
      body,
    );
    rateLimit(`events:${req.ip}`, 120, 60_000);
    await track(b.type, { userId: req.user?._id }, b.props);
    return { ok: true };
  }
}
