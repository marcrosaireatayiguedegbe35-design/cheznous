import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { z } from 'zod';
import { Auth } from '../core/auth';
import { Lead, Listing, Neighborhood, Promotion, Favorite } from '../core/models';
import { fail, parse } from '../core/util';
import { ListingsService } from './listings.service';

/** Adaptateur d'analyse de texte (version à règles ; une version IA pourra s'y substituer). */
export interface ListingTextParser {
  parse(text: string): Promise<Record<string, unknown>>;
}
export class RuleBasedTextParser implements ListingTextParser {
  async parse(text: string) {
    const out: Record<string, any> = { attributes: {} };
    const t = text.toLowerCase();
    const price = t.match(/(\d[\d\s.]{2,})\s*(f\b|fcfa|cfa|francs)/);
    if (price) out.price = Number(price[1]!.replace(/[\s.]/g, ''));
    const k = t.match(/(\d{2,3})\s*k\b/);
    if (!price && k) out.price = Number(k[1]) * 1000;
    const bed = t.match(/(\d+)\s*(chambres?|ch\b)/);
    if (bed) out.attributes.bedrooms = Number(bed[1]);
    if (/entr[ée]e[\s-]*couch[ée]e/.test(t)) {
      out.propertyType = 'entree_coucher';
      out.category = 'housing';
    } else if (/studio/.test(t)) {
      out.propertyType = 'studio';
      out.category = 'housing';
    } else if (/villa/.test(t)) {
      out.propertyType = 'villa';
      out.category = 'housing';
    } else if (/appartement|appart\b/.test(t)) {
      out.propertyType = 'apartment';
      out.category = 'housing';
    }
    if (/meubl[ée]/.test(t) && !/non meubl[ée]/.test(t)) out.attributes.furnished = true;
    const adv = t.match(/(\d+)\s*mois\s*(d'avance|d’avance|avance)|avance\s*(de\s*)?(\d+)\s*mois/);
    if (adv) out.advanceMonths = Number(adv[1] ?? adv[4]);
    const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const nbs: any[] = await Neighborhood.find().lean();
    const found = nbs.find((n) =>
      [n.name, ...(n.aliases ?? [])].some((a: string) => norm(t).includes(norm(a))),
    );
    if (found) out.neighborhoodSlug = found.slug;
    return out;
  }
}

@Controller()
export class ListingsController {
  private parser: ListingTextParser = new RuleBasedTextParser();
  constructor(private readonly svc: ListingsService) {}

  // --- annonceur ---
  @Post('listings') @Auth() create(@Req() r: any, @Body() b: unknown) {
    return this.svc.createDraft(r.user, b);
  }
  @Post('listings/parse-text') @Auth() async parseText(@Body() b: unknown) {
    const { text } = parse(z.object({ text: z.string().min(5).max(5000) }), b);
    return this.parser.parse(text);
  }
  @Get('me/listings') @Auth() async mine(@Req() r: any, @Query('status') status?: string) {
    const list: any[] = await Listing.find({ ownerId: r.user._id, ...(status ? { status } : {}) })
      .sort({ updatedAt: -1 })
      .lean();
    return list
      .filter((l) => l.status !== 'removed')
      .map((l) => ({
        ...this.svc.card(l),
        id: String(l._id),
        status: l.status,
        expiresAt: l.expiresAt,
        rejectedReason: l.rejectedReason,
        counters: l.counters,
        openReports: l.openReports,
        stay: l.stay,
      }));
  }
  @Get('me/listings/:id') @Auth() async mineOne(@Req() r: any, @Param('id') id: string) {
    const l: any = await Listing.findOne({ _id: id, ownerId: r.user._id });
    if (!l) fail(404, 'listing_not_found');
    return this.svc.ownerView(l);
  }
  @Patch('listings/:id') @Auth() update(
    @Req() r: any,
    @Param('id') id: string,
    @Body() b: unknown,
  ) {
    return this.svc.update(r.user, id, b);
  }
  @Post('listings/:id/submit') @Auth() submit(@Req() r: any, @Param('id') id: string) {
    return this.svc.submit(r.user, id);
  }
  @Post('listings/:id/confirm-availability') @Auth() confirm(
    @Req() r: any,
    @Param('id') id: string,
  ) {
    return this.svc.action(r.user, id, 'confirm');
  }
  @Post('listings/:id/mark-rented') @Auth() rented(@Req() r: any, @Param('id') id: string) {
    return this.svc.action(r.user, id, 'rented');
  }
  @Post('listings/:id/pause') @Auth() pause(@Req() r: any, @Param('id') id: string) {
    return this.svc.action(r.user, id, 'pause');
  }
  @Post('listings/:id/reactivate') @Auth() reactivate(@Req() r: any, @Param('id') id: string) {
    return this.svc.action(r.user, id, 'reactivate');
  }
  @Put('listings/:id/blocked-dates') @Auth() blocked(
    @Req() r: any,
    @Param('id') id: string,
    @Body() b: { dates?: unknown },
  ) {
    return this.svc.setBlockedDates(r.user, id, b?.dates);
  }
  @Post('listings/:id/remove') @Auth() remove(@Req() r: any, @Param('id') id: string) {
    return this.svc.action(r.user, id, 'remove');
  }

  @Get('me/listings/:id/stats') @Auth() async stats(@Req() r: any, @Param('id') id: string) {
    const l: any = await Listing.findOne({ _id: id, ownerId: r.user._id }).lean();
    if (!l) fail(404, 'listing_not_found');
    const byChannel: any[] = await Lead.aggregate([
      { $match: { listingId: l._id } },
      { $group: { _id: '$channel', n: { $sum: 1 } } },
    ]);
    const daily: any[] = await Lead.aggregate([
      { $match: { listingId: l._id } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          n: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    return {
      views: l.counters?.views ?? 0,
      contacts: l.counters?.contacts ?? 0,
      favorites: await Favorite.countDocuments({ listingId: l._id }),
      byChannel: Object.fromEntries(byChannel.map((x) => [x._id, x.n])),
      daily: daily.map((d) => ({ day: d._id, contacts: d.n })),
    };
  }

  @Get('me/dashboard') @Auth() async dashboard(@Req() r: any) {
    const mine: any[] = await Listing.find({
      ownerId: r.user._id,
      status: { $ne: 'removed' },
    }).lean();
    const sum = (f: (l: any) => number) => mine.reduce((a, l) => a + f(l), 0);
    const promos = await Promotion.countDocuments({
      ownerId: r.user._id,
      status: { $in: ['active', 'suspended'] },
    });
    return {
      active: mine.filter((l) => l.status === 'published').length,
      views: sum((l) => l.counters?.views ?? 0),
      contacts: sum((l) => l.counters?.contacts ?? 0),
      favorites: await Favorite.countDocuments({ listingId: { $in: mine.map((l) => l._id) } }),
      activePromotions: promos,
      byStatus: mine.reduce((a: any, l) => ((a[l.status] = (a[l.status] ?? 0) + 1), a), {}),
    };
  }

  // --- public ---
  @Get('listings/:ref') @Auth('optional') view(@Req() r: any, @Param('ref') ref: string) {
    return this.svc.publicView(ref, r.user);
  }
  @Get('listings/:ref/similar') similar(@Param('ref') ref: string) {
    return this.svc.similar(ref);
  }
  @Get('search/listings') @Auth('optional') search(@Req() r: any, @Query() q: Record<string, any>) {
    return this.svc.search(q, r.user);
  }
  @Get('search/map') markers(@Query() q: Record<string, any>) {
    return this.svc.markers(q);
  }
  @Get('home') home() {
    return this.svc.home();
  }
  @Get('neighborhoods/:slug') nb(@Param('slug') slug: string) {
    return this.svc.neighborhoodPage(slug);
  }
  @Get('profiles/:slug') profile(@Param('slug') slug: string) {
    return this.svc.profilePage(slug);
  }
}
