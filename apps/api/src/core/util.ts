import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { DEFAULT_RULES, type RuleKey, resolveRule, hasRule } from '@plateforme/shared';
import { z } from 'zod';
import { AnalyticsEvent, AuditLog, Counter, Notification } from './models';

export const cfg = {
  get env() {
    return process.env.NODE_ENV ?? 'development';
  },
  get isProd() {
    return this.env === 'production';
  },
  get secret() {
    return process.env.SESSION_SECRET || 'dev-secret-change-me-dev-secret-change-me';
  },
  get webhookSecret() {
    return process.env.WEBHOOK_SECRET || 'dev-webhook-secret';
  },
  get webOrigins() {
    return (process.env.WEB_ORIGINS || 'http://localhost:3000,http://localhost:3001').split(',');
  },
  get webUrl() {
    return process.env.WEB_URL || 'http://localhost:3000';
  },
  get uploadDir() {
    return process.env.UPLOAD_DIR || 'uploads';
  },
  get country() {
    return process.env.DEFAULT_COUNTRY || 'BJ';
  },
};

/** Erreur API avec code lisible par le client. */
export function fail(status: number, code: string, extra: Record<string, unknown> = {}): never {
  throw new HttpException({ error: code, ...extra }, status);
}

export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    return fail(400, 'validation_error', {
      issues: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return r.data;
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const randomToken = (n = 32) => randomBytes(n).toString('hex');

export function sign(payload: string): string {
  return createHmac('sha256', cfg.secret).update(payload).digest('hex').slice(0, 32);
}
export function verifySig(payload: string, sig: string): boolean {
  const a = Buffer.from(sign(payload));
  const b = Buffer.from(sig || '');
  return a.length === b.length && timingSafeEqual(a, b);
}

const buckets = new Map<string, { n: number; reset: number }>();
/** Limitation de débit en mémoire (à remplacer par Redis en multi-instances). */
export function rateLimit(key: string, max: number, windowMs: number): void {
  if (process.env.DISABLE_RATE_LIMIT === '1') return;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return;
  }
  b.n++;
  if (b.n > max) fail(429, 'rate_limited', { retryAfterMs: b.reset - now });
}

export async function nextSeq(name: string, session?: any): Promise<number> {
  const c = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session },
  );
  return (c as any).seq;
}

export const rules = DEFAULT_RULES;
export const rule = <T>(key: RuleKey, category = '*'): T =>
  resolveRule<T>(rules, key, { country: cfg.country, category });
export const ruleOpt = <T>(key: RuleKey, category = '*'): T | undefined =>
  hasRule(rules, key, { country: cfg.country, category })
    ? resolveRule<T>(rules, key, { country: cfg.country, category })
    : undefined;

export async function audit(
  actorId: unknown,
  action: string,
  entity: string,
  entityId: unknown,
  before?: unknown,
  after?: unknown,
) {
  await AuditLog.create({ actorId, action, entity, entityId: String(entityId), before, after });
}

export async function notify(userId: unknown, type: string, title: string, body = '', link = '') {
  if (!userId) return;
  await Notification.create({ userId, type, title, body, link });
}

export async function track(
  type: string,
  who: { userId?: unknown; anonId?: string },
  props: Record<string, unknown> = {},
) {
  await AnalyticsEvent.create({ type, userId: who.userId, anonId: who.anonId, props });
}

/** R20 : position approximative décalée de façon déterministe (≤ rayon). */
export function approximateLocation(
  exact: { lat: number; lng: number },
  key: string,
  radiusM: number,
): { lat: number; lng: number } {
  const h = createHmac('sha256', cfg.secret).update(key).digest();
  const angle = (h.readUInt16BE(0) / 65535) * 2 * Math.PI;
  const dist = (0.3 + 0.7 * (h.readUInt16BE(2) / 65535)) * radiusM * 0.9;
  const dLat = (dist * Math.cos(angle)) / 111_320;
  const dLng = (dist * Math.sin(angle)) / (111_320 * Math.cos((exact.lat * Math.PI) / 180));
  return { lat: exact.lat + dLat, lng: exact.lng + dLng };
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
