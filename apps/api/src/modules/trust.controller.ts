import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { Auth } from '../core/auth';
import { Listing, Report, User } from '../core/models';
import { syncPromotions } from '../core/promotions';
import { fail, parse, rateLimit, track } from '../core/util';

@Controller()
export class TrustController {
  /** Signalement en un clic (R7 : toujours disponible). */
  @Post('reports') @Auth('optional') async report(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({
        listingId: z.string(),
        reason: z.enum([
          'scam',
          'already_rented',
          'fake_photos',
          'undeclared_intermediary',
          'misleading_price',
          'discriminatory',
          'other',
        ]),
        detail: z.string().max(1000).optional(),
      }),
      body,
    );
    rateLimit(`report:${req.user?._id ?? req.ip}`, 20, 3_600_000);
    const l: any = /^[a-f0-9]{24}$/.test(b.listingId)
      ? await Listing.findById(b.listingId)
      : await Listing.findOne({ ref: b.listingId });
    if (!l) fail(404, 'listing_not_found');
    if (
      req.user &&
      (await Report.exists({ listingId: l._id, authorId: req.user._id, status: 'open' }))
    )
      fail(409, 'already_reported');
    const r = await Report.create({
      listingId: l._id,
      targetUserId: l.ownerId,
      reason: b.reason,
      detail: b.detail,
      authorId: req.user?._id,
    });
    await Listing.updateOne({ _id: l._id }, { $inc: { openReports: 1 } });
    await track('report_submitted', { userId: req.user?._id }, { ref: l.ref, reason: b.reason });
    await syncPromotions(); // R17 : suspension automatique d'un boost
    return { id: String(r._id) };
  }

  @Get('me/reports') @Auth() async mine(@Req() req: any) {
    return Report.find({ authorId: req.user._id }).sort({ createdAt: -1 }).lean();
  }

  /** Niveau 2 : l'utilisateur demande la vérification ; un modérateur la réalise (aucune copie de pièce n'est conservée). */
  @Post('me/verifications/identity-request') @Auth() async request(@Req() req: any) {
    await User.updateOne({ _id: req.user._id }, { 'identity.requestedAt': new Date() });
    return { ok: true };
  }
}
