import { Inject, Injectable } from '@nestjs/common';
import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { EMAIL_PROVIDER, type EmailProvider } from '../adapters/adapters';
import { Lead, Listing, SavedSearch, User } from '../core/models';
import { syncPromotions } from '../core/promotions';
import { cfg, fail, notify, rule, sign, verifySig, track } from '../core/util';
import { ListingsService } from './listings.service';
import { StayService } from './stay.service';

const link = (id: string, answer: string) =>
  `${cfg.webUrl}/api/v1/listings/${id}/availability/${answer}?sig=${sign(`${id}:${answer}`)}`;

@Injectable()
export class JobsService {
  constructor(
    private readonly listings: ListingsService,
    private readonly stay: StayService,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
  ) {}

  /** R12-R16 : relances « Toujours disponible ? » (J+14, J+25) puis masquage à l'expiration. */
  async freshness(now = new Date()) {
    let reminders = 0;
    let expired = 0;
    const reminderDays = rule<number[]>('freshness_reminder_days');
    const live: any[] = await Listing.find({ status: 'published' });
    for (const l of live) {
      if (l.expiresAt <= now) {
        this.listings.transition(l, 'expired', 'system', 'ttl'); // masquée, non supprimée, réactivable
        await l.save();
        await notify(
          l.ownerId,
          'listing_expired',
          'Annonce expirée',
          l.title,
          '/fr/tableau-de-bord',
        );
        expired++;
        continue;
      }
      const days = Math.floor(
        (now.getTime() - (l.lastConfirmedAt ?? l.publishedAt).getTime()) / 86_400_000,
      );
      for (const d of reminderDays) {
        if (days >= d && !l.remindersSent.includes(d)) {
          l.remindersSent.push(d);
          await l.save();
          const owner: any = await User.findById(l.ownerId).lean();
          const body = `Toujours disponible ? Oui : ${link(String(l._id), 'yes')} · Louée : ${link(String(l._id), 'rented')} · Retirer : ${link(String(l._id), 'remove')}`;
          await notify(
            l.ownerId,
            'availability_reminder',
            `Toujours disponible ? ${l.title}`,
            body,
            '/fr/tableau-de-bord',
          );
          if (owner?.email && owner.prefs?.email !== false) {
            await this.email.send({
              to: owner.email,
              subject: 'Votre annonce est-elle toujours disponible ?',
              html: `<p>${body}</p>`,
            });
          }
          reminders++;
          break;
        }
      }
    }
    return { reminders, expired };
  }

  /** Relance du chercheur à J+3 après un contact. */
  async followups(now = new Date()) {
    const days = rule<number>('contact_followup_days');
    const due: any[] = await Lead.find({
      userId: { $ne: null },
      channel: { $in: ['whatsapp', 'phone'] },
      followupSentAt: null,
      createdAt: { $lt: new Date(now.getTime() - days * 86_400_000) },
    }).limit(200);
    for (const lead of due) {
      lead.followupSentAt = now;
      await lead.save();
      await notify(
        lead.userId,
        'followup',
        "Avez-vous pu visiter ? L'annonce était-elle exacte ?",
        '',
        `/fr/demandes?followup=${lead._id}`,
      );
    }
    return { followups: due.length };
  }

  /** Alertes des recherches sauvegardées. */
  async alerts(now = new Date()) {
    const every = { instant: 0, daily: 86_400_000, weekly: 7 * 86_400_000 };
    let sent = 0;
    const all: any[] = await SavedSearch.find();
    for (const s of all) {
      if (now.getTime() - (s.lastSentAt ?? 0).valueOf() < every[s.frequency as keyof typeof every])
        continue;
      const res = await this.listings.search({ ...s.criteria, sort: 'recent', limit: 50 });
      const fresh = res.items;
      const newer: any[] = await Listing.find({
        _id: { $in: fresh.map((i: any) => i.id) },
        publishedAt: { $gt: s.lastSentAt ?? 0 },
      }).lean();
      if (newer.length) {
        await notify(
          s.userId,
          'saved_search',
          `${newer.length} nouvelle(s) annonce(s) pour votre alerte`,
          newer.map((n) => n.title).join(' · '),
          '/fr/favoris',
        );
        sent++;
      }
      s.lastSentAt = now;
      await s.save();
    }
    return { alerts: sent };
  }

  async runAll(now = new Date()) {
    const f = await this.freshness(now);
    const fu = await this.followups(now);
    const al = await this.alerts(now);
    const stayExpired = await this.stay.expirePending(now);
    await syncPromotions(now);
    return { ...f, ...fu, ...al, stayExpired };
  }
}

/** Liens « un clic » (WhatsApp / SMS / e-mail) : Oui / Louée / Retirer, authentifiés par signature. */
@Controller('listings')
export class AvailabilityController {
  constructor(private readonly listings: ListingsService) {}

  @Get(':id/availability/:answer') async answer(
    @Param('id') id: string,
    @Param('answer') answer: string,
    @Query('sig') sig: string,
    @Res() res: any,
  ) {
    if (!['yes', 'rented', 'remove'].includes(answer) || !verifySig(`${id}:${answer}`, sig))
      fail(403, 'bad_signature');
    const l: any = await Listing.findById(id);
    if (!l) fail(404, 'listing_not_found');
    const owner: any = await User.findById(l.ownerId).lean();
    const action =
      answer === 'yes'
        ? l.status === 'published'
          ? 'confirm'
          : 'reactivate'
        : answer === 'rented'
          ? 'rented'
          : 'remove';
    await this.listings.action(owner, id, action);
    await track('listing_confirmed_available', { userId: owner._id }, { id, via: 'link' });
    res.redirect(302, `${cfg.webUrl}/fr/disponibilite?r=${answer}`);
  }
}
