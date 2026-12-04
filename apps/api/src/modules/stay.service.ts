import { Injectable } from '@nestjs/common';
import mongoose from 'mongoose';
import {
  blockedParts,
  endDateOf,
  findRate,
  fullyBookedDates,
  hasConflict,
  isValidDate,
  occupancyOf,
} from '@plateforme/shared';
import { z } from 'zod';
import { Lead, Listing, StayRequest, User } from '../core/models';
import { fail, notify, parse, rule, track } from '../core/util';

const TODAY = () => new Date().toISOString().slice(0, 10);

const requestSchema = z.object({
  rate: z.object({
    code: z.enum(['morning', 'evening', 'day', 'package']),
    days: z.number().int().optional(),
  }),
  startDate: z.string(),
  guests: z.number().int().min(1).max(50).optional(),
  message: z.string().max(500).optional(),
});

/**
 * Demandes de réservation de courte durée. AUCUN paiement : la plateforme ne fait qu'enregistrer la demande,
 * l'hôte accepte ou refuse, et le calendrier se met à jour. Le règlement se fait entre les parties (R1).
 */
@Injectable()
export class StayService {
  /** Parties de journée déjà prises : dates bloquées par l'hôte + réservations acceptées. */
  private occupiedParts(listing: any, accepted: any[]): string[] {
    return [
      ...blockedParts(listing.stay?.blockedDates ?? []),
      ...accepted.flatMap((r) => occupancyOf(r.rate, r.startDate)),
    ];
  }

  /** Recalcule, depuis les demandes acceptées (source de vérité), les parties occupées de l'annonce. */
  async recomputeBooked(listingId: unknown, session?: mongoose.ClientSession) {
    const accepted: any[] = await StayRequest.find({ listingId, status: 'accepted' })
      .session(session ?? null)
      .lean();
    const parts = accepted.flatMap((r) => occupancyOf(r.rate, r.startDate));
    await Listing.updateOne(
      { _id: listingId },
      { $set: { 'stay.bookedParts': parts, 'stay.fullyBooked': fullyBookedDates(parts) } },
      { session },
    );
  }

  async create(user: any, idOrRef: string, body: unknown) {
    const b = parse(requestSchema, body);
    const l: any = /^[a-f0-9]{24}$/.test(idOrRef)
      ? await Listing.findById(idOrRef)
      : await Listing.findOne({ ref: idOrRef });
    if (!l || l.status !== 'published' || l.category !== 'short_stay')
      fail(404, 'listing_not_found');
    if (String(l.ownerId) === String(user._id)) fail(400, 'own_listing');
    if (user.status !== 'active') fail(403, 'account_not_active');
    if (!isValidDate(b.startDate) || b.startDate < TODAY() || b.startDate > TODAYPLUS(365))
      fail(400, 'start_date_invalid');
    const rate = findRate(l.stay?.rates, b.rate.code, b.rate.days);
    if (!rate) fail(400, 'rate_not_found');
    if (b.guests && l.stay?.maxGuests && b.guests > l.stay.maxGuests)
      fail(400, 'too_many_guests', { max: l.stay.maxGuests });

    const accepted: any[] = await StayRequest.find({ listingId: l._id, status: 'accepted' }).lean();
    const wanted = occupancyOf(rate, b.startDate);
    if (hasConflict(this.occupiedParts(l, accepted), wanted)) fail(409, 'dates_unavailable');

    if (
      await StayRequest.exists({
        listingId: l._id,
        guestId: user._id,
        startDate: b.startDate,
        'rate.code': rate.code,
        'rate.days': rate.days,
        status: 'pending',
      })
    ) {
      fail(409, 'already_requested');
    }
    if ((await StayRequest.countDocuments({ guestId: user._id, status: 'pending' })) >= 5)
      fail(429, 'too_many_pending_requests');

    const ttlH = rule<number>('stay_request_ttl_hours', 'short_stay');
    const r: any = await StayRequest.create({
      listingId: l._id,
      ownerId: l.ownerId,
      guestId: user._id,
      rate: {
        code: rate.code,
        days: rate.days,
        price: rate.price,
        start: rate.start,
        end: rate.end,
      },
      startDate: b.startDate,
      endDate: endDateOf(rate, b.startDate),
      guests: b.guests,
      message: b.message,
      total: rate.price,
      expiresAt: new Date(Date.now() + ttlH * 3_600_000),
    });
    // Compté comme contact de l'annonce
    await Lead.create({ listingId: l._id, channel: 'stay', userId: user._id, source: 'site' });
    await Listing.updateOne({ _id: l._id }, { $inc: { 'counters.contacts': 1 } });
    await notify(
      l.ownerId,
      'stay_requested',
      'Nouvelle demande de réservation',
      `${l.title} — du ${r.startDate} au ${r.endDate}`,
      '/fr/tableau-de-bord',
    );
    await track('stay_requested', { userId: user._id }, { ref: l.ref });
    return this.view(r, 'guest');
  }

  async respond(user: any, id: string, action: 'accept' | 'decline' | 'cancel', reason?: string) {
    const r0: any = await StayRequest.findById(id);
    if (!r0) fail(404, 'not_found');
    const isOwner = String(r0.ownerId) === String(user._id);
    const isGuest = String(r0.guestId) === String(user._id);
    if (!isOwner && !isGuest) fail(404, 'not_found');
    if ((action === 'accept' || action === 'decline') && !isOwner) fail(403, 'forbidden');
    if (action === 'cancel' && !isGuest) fail(403, 'forbidden');

    if (action === 'cancel') {
      if (!['pending', 'accepted'].includes(r0.status))
        fail(409, 'invalid_status', { status: r0.status });
      if (r0.status === 'accepted' && r0.startDate < TODAY()) fail(409, 'stay_started');
      const wasAccepted = r0.status === 'accepted';
      r0.status = 'cancelled';
      r0.respondedAt = new Date();
      await r0.save();
      if (wasAccepted) await this.recomputeBooked(r0.listingId); // les dates redeviennent libres
      await notify(
        r0.ownerId,
        'stay_cancelled',
        'Demande de réservation annulée',
        `Du ${r0.startDate} au ${r0.endDate}`,
        '/fr/tableau-de-bord',
      );
      return this.view(r0, 'guest');
    }

    if (r0.status !== 'pending') fail(409, 'invalid_status', { status: r0.status });
    if (r0.expiresAt < new Date()) {
      r0.status = 'expired';
      await r0.save();
      fail(409, 'request_expired');
    }

    if (action === 'decline') {
      r0.status = 'declined';
      r0.declineReason = reason;
      r0.respondedAt = new Date();
      await r0.save();
      await notify(
        r0.guestId,
        'stay_declined',
        'Demande de réservation refusée',
        reason ?? '',
        '/fr/demandes',
      );
      return this.view(r0, 'owner');
    }

    // Acceptation : transaction, pour qu'aucune double réservation ne soit possible même en cas
    // d'acceptations simultanées (les deux écrivent l'annonce : l'une échoue puis revérifie les conflits).
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const req: any = await StayRequest.findById(id).session(session);
        if (!req || req.status !== 'pending') fail(409, 'invalid_status');
        const listing: any = await Listing.findById(req.listingId).session(session);
        const accepted: any[] = await StayRequest.find({
          listingId: req.listingId,
          status: 'accepted',
        })
          .session(session)
          .lean();
        if (
          hasConflict(this.occupiedParts(listing, accepted), occupancyOf(req.rate, req.startDate))
        )
          fail(409, 'dates_unavailable');
        req.status = 'accepted';
        req.respondedAt = new Date();
        await req.save({ session });
        await this.recomputeBooked(req.listingId, session);
      });
    } finally {
      await session.endSession();
    }
    const r: any = await StayRequest.findById(id);
    await notify(
      r.guestId,
      'stay_accepted',
      'Demande de réservation acceptée',
      `Du ${r.startDate} au ${r.endDate}. Contactez l'hôte pour finaliser.`,
      '/fr/demandes',
    );
    await track('stay_accepted', { userId: user._id });

    // Les autres demandes en attente qui chevauchent ces dates sont refusées automatiquement
    const others: any[] = await StayRequest.find({
      listingId: r.listingId,
      status: 'pending',
      _id: { $ne: r._id },
    });
    for (const o of others) {
      if (hasConflict(occupancyOf(r.rate, r.startDate), occupancyOf(o.rate, o.startDate))) {
        o.status = 'declined';
        o.declineReason = 'Dates attribuées à une autre demande';
        o.respondedAt = new Date();
        await o.save();
        await notify(
          o.guestId,
          'stay_declined',
          'Demande de réservation refusée',
          o.declineReason,
          '/fr/demandes',
        );
      }
    }
    return this.view(r, 'owner');
  }

  /** Tâche périodique : une demande sans réponse de l'hôte expire après le délai prévu (24 h par défaut). */
  async expirePending(now = new Date()) {
    const due: any[] = await StayRequest.find({ status: 'pending', expiresAt: { $lt: now } });
    for (const r of due) {
      r.status = 'expired';
      await r.save();
      await notify(
        r.guestId,
        'stay_expired',
        "L'hôte n'a pas répondu à votre demande",
        `Du ${r.startDate} au ${r.endDate}. Vous pouvez en envoyer une autre.`,
        '/fr/demandes',
      );
    }
    return due.length;
  }

  async mine(user: any) {
    const [sent, received]: [any[], any[]] = await Promise.all([
      StayRequest.find({ guestId: user._id }).sort({ createdAt: -1 }).limit(50).lean(),
      StayRequest.find({ ownerId: user._id }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);
    return { sent: await this.views(sent, 'guest'), received: await this.views(received, 'owner') };
  }

  private async views(list: any[], role: 'guest' | 'owner') {
    const listings: any[] = await Listing.find({ _id: { $in: list.map((r) => r.listingId) } })
      .select('ref title photos')
      .lean();
    const users: any[] = await User.find({
      _id: { $in: list.map((r) => (role === 'guest' ? r.ownerId : r.guestId)) },
    })
      .select('name phone profile')
      .lean();
    return list.map((r) =>
      this.view(
        r,
        role,
        listings.find((l) => String(l._id) === String(r.listingId)),
        users.find((u) => String(u._id) === String(role === 'guest' ? r.ownerId : r.guestId)),
      ),
    );
  }

  /** Le numéro de l'autre partie n'est montré qu'après acceptation. */
  view(r: any, role: 'guest' | 'owner', listing?: any, other?: any) {
    const o = r.toObject ? r.toObject() : r;
    return {
      id: String(o._id),
      listing: listing && {
        ref: listing.ref,
        title: listing.title,
        thumb: listing.photos?.[0]?.thumbUrl ?? listing.photos?.[0]?.url,
      },
      rate: o.rate,
      startDate: o.startDate,
      endDate: o.endDate,
      guests: o.guests,
      message: o.message,
      total: o.total,
      status: o.status,
      declineReason: o.declineReason,
      expiresAt: o.expiresAt,
      createdAt: o.createdAt,
      counterpart: other && {
        name: role === 'guest' ? (other.profile?.displayName ?? other.name) : other.name,
        phone: o.status === 'accepted' ? other.phone : undefined,
      },
    };
  }
}

function TODAYPLUS(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}
