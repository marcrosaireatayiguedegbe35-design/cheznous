import { Injectable } from '@nestjs/common';
import {
  availabilityDays,
  BENIN_CITIES,
  coordsFromMapsUrl,
  isMapsUrl,
  isShortMapsLink,
  expandDates,
  normalizeBlockedDates,
  validateRates,
  findDiscriminatoryTerms,
  findExternalContacts,
  generateRef,
  interleaveSponsored,
  validateAdvance,
  validateColivingProfile,
  validateIntermediaryFees,
} from '@plateforme/shared';
import { z } from 'zod';
import { getCategory } from '../core/catalog';
import { FraudSignal, Listing, Neighborhood, Promotion, Sanction, User } from '../core/models';
import { syncPromotions } from '../core/promotions';
import {
  approximateLocation,
  cfg,
  fail,
  notify,
  parse,
  rule,
  rules,
  slugify,
  track,
} from '../core/util';

const feesSchema = z.object({
  visitFee: z.object({ free: z.boolean(), amount: z.number().int().min(0).optional() }).optional(),
  commission: z
    .object({
      none: z.boolean(),
      amount: z.number().int().min(0).optional(),
      months: z.number().min(0).optional(),
    })
    .optional(),
});

export const listingSchema = z.object({
  category: z.string(),
  propertyType: z.string(),
  title: z.string().min(5).max(120),
  description: z.string().max(3000),
  price: z.number().int().positive(),
  period: z.string().default('month'),
  advanceMonths: z.number().min(0).max(60).optional(),
  fees: feesSchema.optional(),
  neighborhoodSlug: z.string(),
  zoneName: z.string().trim().min(2).max(60).optional(),
  citySlug: z.string().max(60).optional(),
  landmark: z.string().max(120).optional(),
  location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  revealAddress: z.boolean().default(false),
  address: z.string().max(200).optional(),
  mapsUrl: z.string().trim().max(600).optional(),
  revealLocation: z.boolean().optional(),
  availableFrom: z.string().optional(),
  attributes: z.record(z.union([z.number(), z.boolean(), z.string()])).default({}),
  coliving: z.record(z.string()).optional(),
  stay: z
    .object({
      rates: z
        .array(
          z.object({
            code: z.enum(['morning', 'evening', 'day', 'package']),
            price: z.number().int(),
            days: z.number().int().optional(),
            start: z.string().optional(),
            end: z.string().optional(),
          }),
        )
        .max(8),
      maxGuests: z.number().int().min(1).max(50).optional(),
      blockedDates: z.array(z.string()).max(366).optional(),
    })
    .optional(),
  photos: z
    .array(
      z.object({
        url: z.string(),
        thumbUrl: z.string().optional(),
        hash: z.string(),
        publicId: z.string().optional(),
      }),
    )
    .max(15)
    .default([]),
  organizationId: z.string().optional(),
});
export const draftSchema = listingSchema.partial();

export const VISIBLE = { status: 'published' } as const;

const priorityVerif = (l: any) => (l.verificationLevel >= 2 ? 1 : 0.3);

@Injectable()
export class ListingsService {
  // ---------- brouillons et édition ----------
  async createDraft(user: any, body: unknown) {
    const b = parse(draftSchema, body);
    if (user.status !== 'active') fail(403, 'account_not_active');
    await this.resolveMaps(b);
    await this.resolveZone(b);
    const nb: any = b.neighborhoodSlug
      ? await Neighborhood.findOne({ slug: b.neighborhoodSlug }).lean()
      : null;
    const doc: any = new Listing({
      ownerId: user._id,
      ownerKind: user.profile?.kind,
      status: 'draft',
      ref: await this.uniqueRef(nb?.cityCode ?? 'CTN'),
      verificationLevel: user.identity?.verifiedAt ? 2 : 1,
    });
    this.apply(doc, b, nb, user);
    await doc.save();
    await track('listing_created', { userId: user._id }, { id: String(doc._id) });
    return this.ownerView(doc);
  }

  async update(user: any, id: string, body: unknown) {
    const doc: any = await this.own(user, id);
    if (['removed', 'rented'].includes(doc.status)) fail(409, 'listing_closed');
    const b = parse(draftSchema, body);
    await this.resolveMaps(b);
    await this.resolveZone(b);
    const nb: any = b.neighborhoodSlug
      ? await Neighborhood.findOne({ slug: b.neighborhoodSlug }).lean()
      : null;
    this.apply(doc, b, nb, user);
    if (['published', 'pending_review'].includes(doc.status)) {
      const errors = await this.validate(doc, user);
      if (errors.length) fail(422, 'listing_invalid', { errors });
    }
    await doc.save();
    return this.ownerView(doc);
  }

  /**
   * Ville choisie dans la liste des villes du Bénin ; quartier saisi librement :
   * rattaché au quartier connu du même nom dans cette ville, sinon créé.
   */
  private async resolveZone(b: any) {
    if (!b.zoneName && !b.citySlug) return;
    const city = BENIN_CITIES.find((c) => c.slug === b.citySlug);
    if (!city) fail(422, 'city_required');
    const name = String(b.zoneName ?? '').trim();
    const slug = slugify(name);
    if (!slug) fail(422, 'zone_invalid');
    let nb: any = await Neighborhood.findOne({
      citySlug: city!.slug,
      $or: [{ slug }, { aliases: name }],
    }).lean();
    if (!nb) {
      const center = b.location
        ? { type: 'Point', coordinates: [b.location.lng, b.location.lat] }
        : { type: 'Point', coordinates: [2.3158, 9.3077] };
      let unique = `${city!.slug}-${slug}`;
      for (let n = 2; await Neighborhood.exists({ slug: unique }); n++)
        unique = `${city!.slug}-${slug}-${n}`;
      nb = await Neighborhood.create({
        name,
        slug: unique,
        city: city!.name,
        citySlug: city!.slug,
        cityCode: city!.code,
        center,
        custom: true,
      });
    }
    b.neighborhoodSlug = nb.slug;
    delete b.zoneName;
    delete b.citySlug;
  }

  /**
   * Lien Google Maps de l'annonceur : hôte en liste blanche, lien court suivi côté serveur
   * (redirections manuelles, chaque étape revérifiée), coordonnées extraites puis utilisées
   * pour la position (privée) et la zone approximative publique (R20).
   */
  private async resolveMaps(b: any) {
    if (b.mapsUrl === undefined) return;
    if (b.mapsUrl === '') {
      b.mapsUrl = undefined;
      return;
    }
    let url: string = b.mapsUrl;
    if (!isMapsUrl(url)) fail(422, 'maps_invalid');
    for (let hop = 0; hop < 4 && isShortMapsLink(url); hop++) {
      let next: string | null = null;
      try {
        const r = await fetch(url, {
          redirect: 'manual',
          signal: AbortSignal.timeout(5000),
          headers: { 'user-agent': 'Mozilla/5.0 (compatible; plateforme-link-check)' },
        });
        next = r.headers.get('location');
      } catch {
        fail(422, 'maps_unreachable');
      }
      if (!next) fail(422, 'maps_no_coords');
      url = new URL(next!, url).toString();
      if (!isMapsUrl(url)) fail(422, 'maps_invalid');
    }
    const p = coordsFromMapsUrl(url);
    if (!p) fail(422, 'maps_no_coords');
    b.mapsUrl = b.mapsUrl.trim();
    b.location = p;
  }

  private apply(doc: any, b: any, nb: any, user: any) {
    for (const k of [
      'category',
      'propertyType',
      'title',
      'description',
      'price',
      'period',
      'advanceMonths',
      'fees',
      'neighborhoodSlug',
      'landmark',
      'revealAddress',
      'address',
      'mapsUrl',
      'revealLocation',
      'attributes',
      'coliving',
      'organizationId',
    ]) {
      if (b[k] !== undefined) doc[k] = b[k];
    }
    if (b.stay) {
      const blocked = normalizeBlockedDates(b.stay.blockedDates ?? doc.stay?.blockedDates ?? []);
      // On conserve les parties déjà réservées (calculées depuis les demandes acceptées)
      doc.stay = {
        ...b.stay,
        blockedDates: blocked ?? [],
        bookedParts: doc.stay?.bookedParts ?? [],
        fullyBooked: doc.stay?.fullyBooked ?? [],
      };
    }
    if (doc.category === 'short_stay' && doc.stay?.rates?.length) {
      const r = validateRates(doc.stay.rates);
      if (r.ok) {
        doc.price = r.minPrice; // « à partir de »
        doc.period = 'day';
      }
    }
    if (b.availableFrom) doc.availableFrom = new Date(b.availableFrom);
    if (b.photos) doc.photos = b.photos.map((p: any, i: number) => ({ ...p, order: i }));
    if (nb) {
      doc.city = nb.city;
      doc.citySlug = nb.citySlug;
    }
    if (b.location) {
      doc.exactLocation = { type: 'Point', coordinates: [b.location.lng, b.location.lat] };
      const a = approximateLocation(b.location, String(doc._id), rule<number>('approx_radius_m'));
      doc.publicLocation = { type: 'Point', coordinates: [a.lng, a.lat] };
    }
    doc.ownerKind = user.profile?.kind ?? doc.ownerKind;
  }

  private async uniqueRef(prefix: string) {
    for (;;) {
      const ref = generateRef(prefix);
      if (!(await Listing.exists({ ref }))) return ref;
    }
  }

  private async own(user: any, id: string) {
    const doc: any = await Listing.findById(id);
    if (!doc || String(doc.ownerId) !== String(user._id)) fail(404, 'listing_not_found');
    return doc;
  }

  // ---------- règles de publication ----------
  async validate(doc: any, user: any): Promise<{ field: string; code: string; params?: any }[]> {
    const errors: { field: string; code: string; params?: any }[] = [];
    const e = (field: string, code: string, params?: any) => errors.push({ field, code, params });
    const cat = getCategory(doc.category);
    if (!cat) e('category', 'unknown_category');
    if (cat && !cat.types.some((t) => t.code === doc.propertyType))
      e('propertyType', 'unknown_type');
    if (!user.profile?.kind) e('profile', 'profile_required');
    if (!user.phoneVerifiedAt) e('phone', 'phone_not_verified');
    if (!doc.title || doc.title.length < 5) e('title', 'title_required');
    if (!(doc.price > 0)) e('price', 'price_required');
    if (!doc.neighborhoodSlug || !(await Neighborhood.exists({ slug: doc.neighborhoodSlug })))
      e('neighborhoodSlug', 'neighborhood_required');
    if (!doc.exactLocation?.coordinates?.length) e('location', 'location_required');
    if (!doc.mapsUrl) e('mapsUrl', 'maps_required');

    // Courte durée : tarifs par créneau / journée / forfait ; ailleurs, pas de tarifs de séjour
    if (doc.category === 'short_stay') {
      const r = validateRates(doc.stay?.rates);
      if (!r.ok) e('stay.rates', r.error);
      if (!doc.stay?.maxGuests) e('stay.maxGuests', 'guests_required');
    } else if (doc.stay?.rates?.length) {
      e('stay', 'stay_not_applicable');
    }
    // R5
    if (doc.category) {
      const adv = validateAdvance(rules, doc.advanceMonths ?? 0, {
        country: cfg.country,
        category: doc.category,
      });
      if (!adv.ok) e('advanceMonths', adv.error.split(':')[0]!, { max: adv.error.split(':')[1] });
      if (['housing', 'room_coliving'].includes(doc.category) && doc.advanceMonths == null)
        e('advanceMonths', 'advance_required');
    }
    // R6
    const fees = validateIntermediaryFees(user.profile?.kind, doc.fees);
    if (!fees.ok) e('fees', fees.error);
    // R8
    if (
      doc.category === 'room_coliving' &&
      ['coliving_room', 'coliving_spot'].includes(doc.propertyType)
    ) {
      if (!validateColivingProfile(doc.coliving)) e('coliving', 'coliving_profile_invalid');
    } else if (doc.coliving && Object.keys(doc.coliving).length) {
      e('coliving', 'coliving_not_applicable');
    }
    const text = `${doc.title} ${doc.description ?? ''} ${doc.landmark ?? ''}`;
    if (findDiscriminatoryTerms(text).length) e('description', 'discriminatory_terms');
    const ext = findExternalContacts(`${doc.description ?? ''} ${doc.title}`);
    if (ext.phones || ext.links) e('description', 'external_contact_in_description');

    // attributs requis du catalogue
    for (const a of cat?.attributes ?? []) {
      if (a.required && (doc.attributes?.[a.code] === undefined || doc.attributes?.[a.code] === ''))
        e(`attributes.${a.code}`, 'attribute_required');
    }
    const min = rule<number>('photos_min');
    const max = rule<number>('photos_max');
    if ((doc.photos?.length ?? 0) < min) e('photos', 'photos_min', { min });
    if ((doc.photos?.length ?? 0) > max) e('photos', 'photos_max', { max });
    return errors;
  }

  /** Dates indisponibles d'une annonce de courte durée (calendrier indicatif, sans réservation). */
  async setBlockedDates(user: any, id: string, dates: unknown) {
    const doc: any = await this.own(user, id);
    if (doc.category !== 'short_stay') fail(409, 'not_short_stay');
    const norm = normalizeBlockedDates(dates as string[]);
    if (!norm) fail(400, 'dates_invalid');
    doc.stay = { ...(doc.stay?.toObject?.() ?? doc.stay ?? {}), blockedDates: norm };
    doc.markModified('stay');
    await doc.save();
    return { blockedDates: norm };
  }

  async submit(user: any, id: string) {
    const doc: any = await this.own(user, id);
    if (!['draft', 'rejected', 'paused'].includes(doc.status))
      fail(409, 'invalid_status', { status: doc.status });
    if (user.status !== 'active') fail(403, 'account_not_active');
    if (await Sanction.exists({ phone: user.phone, type: 'ban' })) fail(403, 'account_banned');
    const errors = await this.validate(doc, user);
    if (errors.length) {
      if (errors.some((x) => x.code === 'external_contact_in_description')) {
        await FraudSignal.create({
          type: 'external_contact_in_description',
          score: 20,
          listingId: doc._id,
          userId: user._id,
        });
      }
      fail(422, 'listing_invalid', { errors });
    }
    const signals = await this.fraudSignals(doc, user);
    for (const s of signals)
      await FraudSignal.create({ ...s, listingId: doc._id, userId: user._id });
    const auto = !!user.identity?.verifiedAt && signals.length === 0;
    const now = new Date();
    doc.verificationLevel = user.identity?.verifiedAt ? 2 : 1;
    this.transition(
      doc,
      auto ? 'published' : 'pending_review',
      String(user._id),
      auto ? 'auto' : 'needs_review',
    );
    if (auto) this.markPublished(doc, now);
    await doc.save();
    await track('listing_published', { userId: user._id }, { id: String(doc._id), auto });
    if (!auto)
      await notify(
        user._id,
        'listing_pending',
        'Annonce en cours de vérification',
        doc.title,
        '/fr/tableau-de-bord',
      );
    return { listing: this.ownerView(doc), signals: signals.map((s) => s.type) };
  }

  markPublished(doc: any, now = new Date()) {
    doc.publishedAt = doc.publishedAt ?? now;
    doc.lastConfirmedAt = now;
    doc.expiresAt = new Date(
      now.getTime() + rule<number>('listing_ttl_days', doc.category) * 86_400_000,
    );
    doc.remindersSent = [];
  }

  transition(doc: any, to: string, actor: string, reason?: string) {
    doc.history.push({ from: doc.status, to, actor, reason, at: new Date() });
    doc.status = to;
  }

  /** Signaux de fraude automatiques (Phase 1). */
  async fraudSignals(doc: any, user: any) {
    const out: { type: string; score: number; details?: any }[] = [];
    const hashes = (doc.photos ?? []).map((p: any) => p.hash).filter(Boolean);
    if (hashes.length) {
      const reused = await Listing.find({
        ownerId: { $ne: user._id },
        status: { $nin: ['removed', 'rejected'] },
        'photos.hash': { $in: hashes },
      })
        .select('ref')
        .lean();
      if (reused.length)
        out.push({
          type: 'photo_reuse',
          score: 60,
          details: { refs: reused.map((r: any) => r.ref) },
        });
    }
    const comps: any[] = await Listing.find({
      status: 'published',
      neighborhoodSlug: doc.neighborhoodSlug,
      propertyType: doc.propertyType,
      _id: { $ne: doc._id },
    })
      .select('price')
      .lean();
    if (comps.length >= 5) {
      const sorted = comps.map((c) => c.price).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)]!;
      if (doc.price < median * 0.4)
        out.push({ type: 'price_anomaly', score: 40, details: { median } });
    }
    if (Date.now() - new Date(user.createdAt).getTime() < 7 * 86_400_000) {
      const recent = await Listing.countDocuments({
        ownerId: user._id,
        createdAt: { $gt: new Date(Date.now() - 3_600_000) },
      });
      if (recent >= 5) out.push({ type: 'mass_publication', score: 50, details: { recent } });
    }
    if (await Sanction.exists({ phone: user.phone }))
      out.push({ type: 'flagged_phone', score: 70 });
    return out;
  }

  // ---------- actions annonceur ----------
  async action(user: any, id: string, action: string) {
    const doc: any = await this.own(user, id);
    const now = new Date();
    switch (action) {
      case 'confirm':
        if (!['published', 'expired', 'hidden', 'paused'].includes(doc.status))
          fail(409, 'invalid_status');
        if (doc.status !== 'published')
          this.transition(doc, 'published', String(user._id), 'confirmed');
        this.markPublished(doc, now);
        await track('listing_confirmed_available', { userId: user._id }, { id });
        break;
      case 'rented':
        this.transition(doc, 'rented', String(user._id));
        await track('listing_rented', { userId: user._id }, { id });
        break;
      case 'pause':
        if (doc.status !== 'published') fail(409, 'invalid_status');
        this.transition(doc, 'paused', String(user._id));
        break;
      case 'reactivate':
        if (!['expired', 'hidden', 'paused'].includes(doc.status)) fail(409, 'invalid_status');
        if (user.status !== 'active') fail(403, 'account_not_active');
        this.transition(doc, 'published', String(user._id), 'reactivated');
        this.markPublished(doc, now);
        break;
      case 'remove':
        this.transition(doc, 'removed', String(user._id));
        break;
      default:
        fail(400, 'unknown_action');
    }
    await doc.save();
    await syncPromotions();
    return this.ownerView(doc);
  }

  // ---------- vues ----------
  ownerView(doc: any) {
    const o = doc.toObject ? doc.toObject() : doc;
    return {
      ...o,
      id: String(o._id),
      location: o.exactLocation
        ? { lat: o.exactLocation.coordinates[1], lng: o.exactLocation.coordinates[0] }
        : undefined,
    };
  }

  badges(l: any, owner: any, now = new Date()) {
    const b: { type: string; date?: Date; days?: number }[] = [];
    if (owner?.phoneVerifiedAt) b.push({ type: 'phoneVerified' });
    if (owner?.identity?.verifiedAt)
      b.push({ type: 'identityVerified', date: owner.identity.verifiedAt });
    if (l.lastConfirmedAt)
      b.push({ type: 'availabilityConfirmed', days: availabilityDays(l.lastConfirmedAt, now) });
    return b;
  }

  card(l: any, owner?: any) {
    const c = l.publicLocation?.coordinates;
    return {
      id: String(l._id),
      ref: l.ref,
      title: l.title,
      price: l.price,
      period: l.period,
      category: l.category,
      propertyType: l.propertyType,
      neighborhoodSlug: l.neighborhoodSlug,
      city: l.city,
      bedrooms: l.attributes?.bedrooms,
      furnished: l.attributes?.furnished,
      bathrooms: l.attributes?.bathrooms,
      maxGuests: l.stay?.maxGuests,
      area: l.attributes?.area,
      thumb: l.photos?.[0]?.thumbUrl ?? l.photos?.[0]?.url,
      ownerKind: l.ownerKind,
      verificationLevel: l.verificationLevel,
      badges: owner ? this.badges(l, owner) : undefined,
      availabilityDays: l.lastConfirmedAt ? availabilityDays(l.lastConfirmedAt) : undefined,
      location: c ? { lat: c[1], lng: c[0] } : undefined,
    };
  }

  async publicView(ref: string, viewer?: any) {
    const l: any = await Listing.findOne({ ref }).lean();
    if (!l) fail(404, 'listing_not_found');
    const isOwner = viewer && String(viewer._id) === String(l.ownerId);
    const isStaff = !!viewer?.staffRole;
    if (l.status !== 'published' && !isOwner && !isStaff) fail(404, 'listing_not_found');
    const owner: any = await User.findById(l.ownerId).lean();
    const count = await Listing.countDocuments({ ownerId: l.ownerId, status: 'published' });
    if (!isOwner) {
      await Listing.updateOne({ _id: l._id }, { $inc: { 'counters.views': 1 } });
      await track('listing_viewed', { userId: viewer?._id }, { ref });
    }
    const nb: any = await Neighborhood.findOne({ slug: l.neighborhoodSlug }).lean();
    return {
      ...this.card(l, owner),
      description: l.description,
      advanceMonths: l.advanceMonths,
      fees: l.fees,
      landmark: l.landmark,
      neighborhood: nb ? { slug: nb.slug, name: nb.name } : undefined,
      attributes: l.attributes,
      coliving: l.coliving,
      photos: l.photos?.map((p: any) => ({ url: p.url, thumbUrl: p.thumbUrl })),
      availableFrom: l.availableFrom,
      status: l.status,
      radiusM: rule<number>('approx_radius_m'),
      stay: l.stay && {
        rates: l.stay.rates,
        maxGuests: l.stay.maxGuests,
        booked: (l.stay.bookedParts ?? []).filter(
          (p: string) => p.slice(0, 10) >= new Date().toISOString().slice(0, 10),
        ),
        // Indicatif : dates déjà occupées (à venir seulement)
        blockedDates: (l.stay.blockedDates ?? []).filter(
          (d: string) => d >= new Date().toISOString().slice(0, 10),
        ),
      },
      owner: owner && {
        displayName: owner.profile?.displayName,
        kind: owner.profile?.kind,
        slug: owner.profile?.slug,
        since: owner.createdAt,
        identityVerifiedAt: owner.identity?.verifiedAt,
        phoneVerified: !!owner.phoneVerifiedAt,
        listingsCount: count,
      },
      revealAddress: !!l.revealAddress,
      // Carte Google Maps partagée par l'annonceur (option activée par défaut, décochable)
      placeMap:
        l.mapsUrl && l.revealLocation !== false && l.exactLocation?.coordinates?.length
          ? {
              lat: l.exactLocation.coordinates[1],
              lng: l.exactLocation.coordinates[0],
              mapsUrl: l.mapsUrl,
            }
          : undefined,
    };
  }

  async similar(ref: string) {
    const l: any = await Listing.findOne({ ref }).lean();
    if (!l) fail(404, 'listing_not_found');
    const list: any[] = await Listing.find({
      status: 'published',
      expiresAt: { $gt: new Date() },
      _id: { $ne: l._id },
      neighborhoodSlug: l.neighborhoodSlug,
      price: { $gte: l.price * 0.75, $lte: l.price * 1.25 },
    })
      .limit(6)
      .lean();
    return list.map((x) => this.card(x));
  }

  // ---------- recherche ----------
  private async filter(q: Record<string, any>) {
    const now = new Date();
    const f: any = { status: 'published', expiresAt: { $gt: now } };
    if (q.category) f.category = q.category;
    if (q.guests) f['stay.maxGuests'] = { $gte: Number(q.guests) };
    if (q.from && q.to) {
      // Disponibilité indicative : on exclut les annonces dont une date de la période est marquée occupée
      const days = expandDates(String(q.from), String(q.to));
      if (days) {
        f.category = 'short_stay';
        f['stay.blockedDates'] = { $nin: days };
        f['stay.fullyBooked'] = { $nin: days };
      }
    }
    if (q.type) f.propertyType = q.type;
    if (q.city) f.citySlug = q.city;
    if (q.neighborhoods) f.neighborhoodSlug = { $in: String(q.neighborhoods).split(',') };
    if (q.minPrice || q.maxPrice) {
      f.price = {};
      if (q.minPrice) f.price.$gte = Number(q.minPrice);
      if (q.maxPrice) f.price.$lte = Number(q.maxPrice);
    }
    if (q.bedrooms) f['attributes.bedrooms'] = { $gte: Number(q.bedrooms) };
    if (q.bathrooms) f['attributes.bathrooms'] = { $gte: Number(q.bathrooms) };
    if (q.minArea || q.maxArea) {
      f['attributes.area'] = {};
      if (q.minArea) f['attributes.area'].$gte = Number(q.minArea);
      if (q.maxArea) f['attributes.area'].$lte = Number(q.maxArea);
    }
    if (q.furnished === 'true') f['attributes.furnished'] = true;
    if (q.furnished === 'false') f['attributes.furnished'] = { $ne: true };
    if (q.availableBefore)
      f.$or = [{ availableFrom: null }, { availableFrom: { $lte: new Date(q.availableBefore) } }];
    if (Number(q.minVerification) >= 2) f.verificationLevel = { $gte: 2 };
    if (q.excludeIntermediaries === 'true') f.ownerKind = { $ne: 'intermediary' };
    if (q.q) f.$text = { $search: String(q.q) };
    if (q.near) {
      const [lat, lng, r] = String(q.near).split(',').map(Number);
      if ([lat, lng].every((n) => Number.isFinite(n))) {
        f.publicLocation = { $geoWithin: { $centerSphere: [[lng, lat], (r || 1000) / 6_378_100] } };
      }
    }
    if (q.bbox) {
      const [w, s, e, n] = String(q.bbox).split(',').map(Number);
      if ([w, s, e, n].every((x) => Number.isFinite(x))) {
        f.publicLocation = {
          $geoWithin: {
            $box: [
              [w, s],
              [e, n],
            ],
          },
        };
      }
    }
    return f;
  }

  async search(q: Record<string, any>, viewer?: any) {
    const f = await this.filter(q);
    const limit = Math.min(Number(q.limit) || 20, 50);
    const page = Math.max(Number(q.page) || 1, 1);
    const sort = q.sort ?? 'relevance';
    const projection = q.q ? { score: { $meta: 'textScore' } } : {};
    let query = Listing.find(f, projection).limit(500);
    if (sort === 'recent') query = query.sort({ publishedAt: -1 });
    else if (sort === 'price_asc') query = query.sort({ price: 1 });
    else if (sort === 'price_desc') query = query.sort({ price: -1 });
    else if (sort === 'confirmed') query = query.sort({ lastConfirmedAt: -1 });
    const all: any[] = await query.lean();
    if (sort === 'relevance') {
      const maxText = Math.max(1, ...all.map((l) => l.score ?? 0));
      const fresh = (l: any) =>
        1 - Math.min(availabilityDays(l.lastConfirmedAt ?? l.publishedAt ?? new Date()) / 30, 1);
      const sc = (l: any) =>
        q.q
          ? 0.5 * ((l.score ?? 0) / maxText) + 0.3 * fresh(l) + 0.2 * priorityVerif(l)
          : 0.6 * fresh(l) + 0.4 * priorityVerif(l);
      all.sort((a, b) => sc(b) - sc(a));
    }
    const total = all.length;
    const ratio = rule<{ sponsored: number; per: number }>('sponsored_ratio');
    const pageItems = all.slice((page - 1) * limit, page * limit);

    // Sponsorisés (R18) : même filtre, promotion active ; ne retire jamais d'organique pertinent (R19).
    const promos: any[] = await Promotion.find({ status: 'active' }).lean();
    const sponsoredIds = new Set<string>();
    for (const p of promos) {
      if (p.targetType === 'listing') sponsoredIds.add(String(p.targetId));
    }
    const profileOwners = new Set(
      promos.filter((p) => p.targetType === 'profile').map((p) => String(p.ownerId)),
    );
    const pool = all.filter(
      (l) => sponsoredIds.has(String(l._id)) || profileOwners.has(String(l.ownerId)),
    );
    const spPerPage = ratio.sponsored * Math.floor(limit / ratio.per);
    const spSlice = pool.slice((page - 1) * spPerPage, page * spPerPage);
    const spIds = new Set(spSlice.map((l) => String(l._id)));
    const organic = pageItems.filter((l) => !spIds.has(String(l._id)));
    const merged = interleaveSponsored(organic, spSlice, ratio);
    for (const l of spSlice) {
      const p = promos.find(
        (x) =>
          (x.targetType === 'listing' && String(x.targetId) === String(l._id)) ||
          (x.targetType === 'profile' && String(x.ownerId) === String(l.ownerId)),
      );
      if (p) await Promotion.updateOne({ _id: p._id }, { $inc: { 'stats.impressions': 1 } });
    }
    await track('search_performed', { userId: viewer?._id }, { q: q.q, total });
    return {
      total,
      page,
      limit,
      items: merged.map((l: any) => ({ ...this.card(l), sponsored: l.sponsored === true })),
    };
  }

  async markers(q: Record<string, any>) {
    const f = await this.filter(q);
    const all: any[] = await Listing.find(f).limit(300).lean();
    return all.map((l) => ({
      ref: l.ref,
      title: l.title,
      thumb: l.photos?.[0]?.thumbUrl ?? l.photos?.[0]?.url,
      bedrooms: l.attributes?.bedrooms,
      bathrooms: l.attributes?.bathrooms,
      neighborhoodSlug: l.neighborhoodSlug,
      price: l.price,
      location: { lat: l.publicLocation.coordinates[1], lng: l.publicLocation.coordinates[0] },
      radiusM: rule<number>('approx_radius_m'),
    }));
  }

  async home() {
    const now = new Date();
    const recent: any[] = await Listing.find({
      status: 'published',
      expiresAt: { $gt: now },
      verificationLevel: { $gte: 1 },
    })
      .sort({ publishedAt: -1 })
      .limit(8)
      .lean();
    const nbs: any[] = await Listing.aggregate([
      { $match: { status: 'published', expiresAt: { $gt: now } } },
      { $group: { _id: '$neighborhoodSlug', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]);
    const names: any[] = await Neighborhood.find({ slug: { $in: nbs.map((n) => n._id) } }).lean();
    const promos: any[] = await Promotion.find({ status: 'active', targetType: 'profile' })
      .limit(6)
      .lean();
    const advertisers: any[] = await User.find({
      _id: { $in: promos.map((p) => p.ownerId) },
    }).lean();
    const spPromo: any[] = await Promotion.find({ status: 'active', targetType: 'listing' })
      .limit(1)
      .lean();
    const sponsored: any[] = spPromo.length
      ? await Listing.find({ _id: spPromo[0].targetId }).lean()
      : [];
    return {
      recent: recent.map((l) => this.card(l)),
      sponsored: sponsored.map((l) => ({ ...this.card(l), sponsored: true })),
      neighborhoods: nbs.map((n) => ({
        slug: n._id,
        count: n.count,
        name: names.find((x) => x.slug === n._id)?.name ?? n._id,
      })),
      advertisers: advertisers.map((u) => ({
        displayName: u.profile?.displayName,
        slug: u.profile?.slug,
        kind: u.profile?.kind,
      })),
    };
  }

  async neighborhoodPage(slug: string) {
    const nb: any = await Neighborhood.findOne({ slug }).lean();
    if (!nb) fail(404, 'neighborhood_not_found');
    const list: any[] = await Listing.find({
      status: 'published',
      neighborhoodSlug: slug,
      expiresAt: { $gt: new Date() },
    })
      .sort({ publishedAt: -1 })
      .limit(30)
      .lean();
    const prices = list.map((l) => l.price).sort((a, b) => a - b);
    return {
      neighborhood: { slug: nb.slug, name: nb.name, city: nb.city, description: nb.description },
      stats: {
        count: list.length,
        medianPrice: prices.length ? prices[Math.floor(prices.length / 2)] : null,
      },
      listings: list.map((l) => this.card(l)),
    };
  }

  async profilePage(slug: string) {
    const u: any = await User.findOne({ 'profile.slug': slug }).lean();
    if (!u) fail(404, 'profile_not_found');
    const list: any[] = await Listing.find({
      ownerId: u._id,
      status: 'published',
      expiresAt: { $gt: new Date() },
    }).lean();
    return {
      displayName: u.profile.displayName,
      kind: u.profile.kind,
      since: u.createdAt,
      phoneVerified: !!u.phoneVerifiedAt,
      identityVerifiedAt: u.identity?.verifiedAt,
      listings: list.map((l) => this.card(l)),
    };
  }
}
