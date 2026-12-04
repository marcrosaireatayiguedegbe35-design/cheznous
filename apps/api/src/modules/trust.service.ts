import { Injectable } from '@nestjs/common';
import { Listing, Report, Sanction, Session, User } from '../core/models';
import { syncPromotions } from '../core/promotions';
import { audit, fail, notify } from '../core/util';

export const REPORT_SEVERITY: Record<string, number> = {
  scam: 50,
  fake_photos: 40,
  discriminatory: 40,
  undeclared_intermediary: 25,
  misleading_price: 25,
  already_rented: 10,
  other: 5,
};

@Injectable()
export class TrustService {
  async recountReports(listingId: unknown) {
    const n = await Report.countDocuments({ listingId, status: 'open' });
    await Listing.updateOne({ _id: listingId }, { openReports: n });
  }

  /** Sanctions : avertissement, masquage, suspension temporaire, bannissement (compte + numéro). */
  async sanction(actor: any, userId: string, type: string, reason: string, days?: number) {
    const u: any = await User.findById(userId);
    if (!u) fail(404, 'user_not_found');
    if (u.staffRole) fail(403, 'cannot_sanction_staff');
    const endsAt = days ? new Date(Date.now() + days * 86_400_000) : undefined;
    await Sanction.create({
      userId: u._id,
      phone: u.phone,
      type,
      reason,
      endsAt,
      createdBy: actor._id,
    });
    if (type === 'hide_listings' || type === 'suspend' || type === 'ban') {
      const hidden = await Listing.find({
        ownerId: u._id,
        status: { $in: ['published', 'pending_review'] },
      });
      for (const l of hidden) {
        l.history.push({
          from: l.status,
          to: 'hidden',
          actor: String(actor._id),
          reason: `sanction:${type}`,
          at: new Date(),
        });
        l.status = 'hidden';
        await l.save();
      }
    }
    if (type === 'suspend') {
      u.status = 'suspended';
      u.suspendedUntil = endsAt;
      await u.save();
      await Session.deleteMany({ userId: u._id });
    }
    if (type === 'ban') {
      u.status = 'banned';
      await u.save();
      await Session.deleteMany({ userId: u._id });
    }
    await notify(u._id, 'sanction', `Mesure appliquée à votre compte : ${type}`, reason);
    await audit(actor._id, `sanction:${type}`, 'user', u._id, undefined, { reason, days });
    await syncPromotions();
    return { ok: true };
  }

  async decideReport(actor: any, reportId: string, decision: string, note?: string, days?: number) {
    const r: any = await Report.findById(reportId);
    if (!r) fail(404, 'report_not_found');
    const l: any = r.listingId ? await Listing.findById(r.listingId) : null;
    const ownerId = l?.ownerId ?? r.targetUserId;
    switch (decision) {
      case 'dismiss':
        break;
      case 'hide_listing':
        if (l && ['published', 'pending_review', 'paused'].includes(l.status)) {
          l.history.push({
            from: l.status,
            to: 'hidden',
            actor: String(actor._id),
            reason: 'report',
            at: new Date(),
          });
          l.status = 'hidden';
          await l.save();
        }
        break;
      case 'warn':
        await this.sanction(actor, String(ownerId), 'warning', note ?? 'Avertissement');
        break;
      case 'suspend_user':
        await this.sanction(actor, String(ownerId), 'suspend', note ?? 'Suspension', days ?? 7);
        break;
      case 'ban_user':
        await this.sanction(actor, String(ownerId), 'ban', note ?? 'Bannissement');
        break;
      default:
        fail(400, 'unknown_decision');
    }
    r.status = 'resolved';
    r.decision = decision + (note ? `: ${note}` : '');
    r.moderatorId = actor._id;
    await r.save();
    if (['hide_listing', 'suspend_user', 'ban_user'].includes(decision) && l) {
      await Report.updateMany(
        { listingId: l._id, status: 'open' },
        { status: 'resolved', decision: `auto:${decision}`, moderatorId: actor._id },
      );
    }
    if (l) await this.recountReports(l._id);
    await audit(actor._id, `report:${decision}`, 'report', r._id, undefined, { note });
    await syncPromotions();
    return r;
  }
}
