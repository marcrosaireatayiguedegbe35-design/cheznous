import { canBoost } from '@plateforme/shared';
import { Listing, Promotion, User } from './models';
import { notify } from './util';

/** R17 : éligibilité d'une cible de promotion à l'instant t. */
export async function targetEligible(p: any, now = new Date()): Promise<boolean> {
  const owner: any = await User.findById(p.ownerId).lean();
  if (!owner || owner.status !== 'active') return false;
  if (p.targetType === 'listing') {
    const l: any = await Listing.findById(p.targetId).lean();
    if (!l) return false;
    return canBoost({
      status: l.status,
      expiresAt: l.expiresAt ?? new Date(0),
      ownerPhoneVerified: !!owner.phoneVerifiedAt,
      openReports: l.openReports ?? 0,
      now,
    }).ok;
  }
  const eligibleListing = await Listing.exists({
    ownerId: p.ownerId,
    status: 'published',
    expiresAt: { $gt: now },
    openReports: 0,
  });
  return !!owner.phoneVerifiedAt && !!eligibleListing;
}

/**
 * Cycle de vie des promotions : activation, suspension (temps restant conservé),
 * reprise et fin. Appelée après chaque changement d'état d'une annonce et par la tâche périodique.
 */
export async function syncPromotions(now = new Date()) {
  const promos: any[] = await Promotion.find({
    status: { $in: ['scheduled', 'active', 'suspended'] },
  });
  for (const p of promos) {
    const ok = await targetEligible(p, now);
    if (p.status === 'scheduled') {
      if (ok && p.startsAt <= now) {
        p.status = 'active';
        await p.save();
      }
    } else if (p.status === 'active') {
      if (p.endsAt <= now) {
        p.status = 'completed';
        await p.save();
        await notify(p.ownerId, 'promotion_ended', 'Promotion terminée', '', '/fr/tableau-de-bord');
      } else if (!ok) {
        p.status = 'suspended';
        p.remainingMs = p.endsAt.getTime() - now.getTime();
        await p.save();
        await notify(
          p.ownerId,
          'promotion_suspended',
          'Promotion suspendue',
          "Votre annonce n'est plus éligible (expirée, masquée ou signalée). Le temps restant est conservé.",
          '/fr/tableau-de-bord',
        );
      }
    } else if (p.status === 'suspended' && ok) {
      p.status = 'active';
      p.endsAt = new Date(now.getTime() + (p.remainingMs ?? 0));
      await p.save();
      await notify(p.ownerId, 'promotion_resumed', 'Promotion reprise', '', '/fr/tableau-de-bord');
    }
  }
}
