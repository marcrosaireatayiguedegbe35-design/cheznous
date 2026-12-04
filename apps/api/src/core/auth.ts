import { scrypt as _scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { normalizePhone } from '@plateforme/shared';
import { z } from 'zod';
import {
  EMAIL_PROVIDER,
  SMS_PROVIDER,
  type EmailProvider,
  type SmsProvider,
} from '../adapters/adapters';
import { Otp, Session, User } from './models';
import { audit, cfg, fail, notify, parse, randomToken, rateLimit, sha256 } from './util';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function verifyPassword(pw: string, stored?: string): Promise<boolean> {
  if (!stored) return false;
  const [, saltHex, keyHex] = stored.split('$');
  const key = await scrypt(pw, Buffer.from(saltHex!, 'hex'), 64);
  const expected = Buffer.from(keyHex!, 'hex');
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Permissions par rôle interne (RBAC). */
export const STAFF_PERMISSIONS: Record<string, string[]> = {
  super_admin: ['*'],
  moderator: [
    'dashboard',
    'moderation',
    'listings',
    'listings:read',
    'verification',
    'sanction',
    'users:read',
  ],
  support: ['dashboard', 'users', 'users:read', 'listings:read'],
  finance: ['dashboard', 'finance', 'users:read'],
  content_editor: ['dashboard', 'content', 'geo'],
};
export const hasPermission = (role: string | undefined, perm: string) => {
  const p = role ? STAFF_PERMISSIONS[role] : undefined;
  return !!p && (p.includes('*') || p.includes(perm));
};

export type AuthMeta = { kind: 'user' | 'staff' | 'optional'; perm?: string };
export const Auth = (kind: AuthMeta['kind'] = 'user', perm?: string) =>
  SetMetadata('auth', { kind, perm } satisfies AuthMeta);

export const SESSION_COOKIE = 'sid';
const parseCookies = (h?: string) =>
  Object.fromEntries(
    (h ?? '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter((p) => p.length === 2)
      .map(([k, v]) => [k, decodeURIComponent(v!)]),
  );

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const meta = this.reflector.get<AuthMeta | undefined>('auth', ctx.getHandler());

    // CSRF : les requêtes qui modifient l'état doivent venir d'une origine connue (SameSite=Lax en plus).
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin as string | undefined;
      if (origin && !cfg.webOrigins.includes(origin)) fail(403, 'bad_origin');
    }

    const sid = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (sid) {
      const session = await Session.findOne({
        tokenHash: sha256(sid),
        expiresAt: { $gt: new Date() },
      }).lean();
      if (session) {
        const user: any = await User.findById((session as any).userId).lean();
        if (user && !user.deletedAt) {
          if (
            user.status === 'suspended' &&
            user.suspendedUntil &&
            user.suspendedUntil < new Date()
          ) {
            await User.updateOne(
              { _id: user._id },
              { status: 'active', $unset: { suspendedUntil: 1 } },
            );
            user.status = 'active';
          }
          req.user = user;
          req.sessionId = String((session as any)._id);
        }
      }
    }

    if (!meta || meta.kind === 'optional') return true;
    if (!req.user) fail(401, 'unauthenticated');
    if (['banned'].includes(req.user.status)) fail(403, 'account_banned');
    if (meta.kind === 'staff') {
      if (!hasPermission(req.user.staffRole, meta.perm ?? '*')) fail(403, 'forbidden');
    }
    return true;
  }
}

const phoneSchema = z
  .string()
  .min(6)
  .transform((v, c) => {
    const r = normalizePhone(v);
    if (!r.ok) {
      c.addIssue({ code: 'custom', message: 'invalid_phone' });
      return z.NEVER;
    }
    return r.e164;
  });

export const publicUser = (u: any) =>
  u && {
    id: String(u._id),
    phone: u.phone,
    email: u.email,
    name: u.name,
    status: u.status,
    phoneVerified: !!u.phoneVerifiedAt,
    staffRole: u.staffRole,
    permissions: u.staffRole ? STAFF_PERMISSIONS[u.staffRole] : undefined,
    profile: u.profile?.kind ? u.profile : undefined,
    identityVerifiedAt: u.identity?.verifiedAt,
    identityPending: !!u.identity?.requestedAt && !u.identity?.verifiedAt,
    prefs: u.prefs,
  };

@Injectable()
export class AuthService {
  constructor(
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Inject(EMAIL_PROVIDER) readonly email: EmailProvider,
  ) {}

  async register(body: unknown) {
    const b = parse(
      z.object({
        phone: phoneSchema,
        name: z.string().min(2).max(80),
        password: z.string().min(8).max(100),
        email: z.string().email().optional(),
        acceptTerms: z.literal(true),
      }),
      body,
    );
    rateLimit(`register:${b.phone}`, 5, 600_000);
    const existing: any = await User.findOne({ phone: b.phone });
    if (existing?.phoneVerifiedAt) fail(409, 'phone_taken');
    const passwordHash = await hashPassword(b.password);
    const user: any = await User.findOneAndUpdate(
      { phone: b.phone },
      {
        phone: b.phone,
        name: b.name,
        email: b.email,
        passwordHash,
        status: 'pending',
        termsVersion: 'v0-placeholder',
        termsAcceptedAt: new Date(),
      },
      { upsert: true, new: true },
    );
    const devCode = await this.sendOtp(b.phone, 'signup');
    return { userId: String(user._id), devCode };
  }

  async sendOtp(phone: string, purpose: 'signup' | 'login' | 'reset'): Promise<string | undefined> {
    rateLimit(`otp:${phone}`, 5, 600_000);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    await Otp.deleteMany({ phone, purpose });
    await Otp.create({
      phone,
      purpose,
      codeHash: sha256(code + phone + cfg.secret),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    });
    await this.sms.send(phone, `Votre code de vérification : ${code}`);
    return cfg.isProd ? undefined : code;
  }

  async requestOtp(body: unknown) {
    const b = parse(
      z.object({ phone: phoneSchema, purpose: z.enum(['signup', 'login', 'reset']) }),
      body,
    );
    const u = await User.findOne({ phone: b.phone });
    // Réponse identique que le compte existe ou non (pas d'énumération).
    const devCode = u ? await this.sendOtp(b.phone, b.purpose) : undefined;
    return { sent: true, devCode };
  }

  async checkOtp(phone: string, purpose: string, code: string) {
    const otp: any = await Otp.findOne({ phone, purpose });
    if (!otp || otp.expiresAt < new Date()) fail(400, 'otp_expired');
    if (otp.attempts >= 5) fail(429, 'otp_too_many_attempts');
    if (otp.codeHash !== sha256(code + phone + cfg.secret)) {
      await Otp.updateOne({ _id: otp._id }, { $inc: { attempts: 1 } });
      fail(400, 'otp_invalid');
    }
    await Otp.deleteOne({ _id: otp._id });
  }

  async verifyOtp(body: unknown, meta: { ip?: string; ua?: string }) {
    const b = parse(
      z.object({
        phone: phoneSchema,
        code: z.string().length(6),
        purpose: z.enum(['signup', 'login']),
      }),
      body,
    );
    await this.checkOtp(b.phone, b.purpose, b.code);
    const user: any = await User.findOne({ phone: b.phone });
    if (!user) fail(404, 'user_not_found');
    this.assertCanLogin(user, b.purpose === 'signup');
    if (!user.phoneVerifiedAt) {
      user.phoneVerifiedAt = new Date();
      user.status = 'active';
      await user.save();
      await notify(user._id, 'welcome', 'Bienvenue', 'Votre téléphone est vérifié.');
    }
    return { user, ...(await this.createSession(user._id, meta)) };
  }

  private assertCanLogin(user: any, allowPending = false) {
    if (user.deletedAt) fail(404, 'user_not_found');
    if (user.status === 'banned') fail(403, 'account_banned');
    if (user.status === 'suspended') fail(403, 'account_suspended');
    if (user.status === 'pending' && !allowPending) fail(403, 'phone_not_verified');
  }

  async login(body: unknown, meta: { ip?: string; ua?: string }) {
    const b = parse(z.object({ phone: phoneSchema, password: z.string().min(1) }), body);
    rateLimit(`login:${b.phone}`, 20, 600_000);
    const user: any = await User.findOne({ phone: b.phone });
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      fail(429, 'account_locked', { until: user.lockedUntil });
    }
    const ok = user && (await verifyPassword(b.password, user.passwordHash));
    if (!ok) {
      if (user) {
        const n = (user.failedLogins ?? 0) + 1;
        const lock =
          n >= 5 ? new Date(Date.now() + Math.min(2 ** (n - 5), 60) * 60_000) : undefined;
        await User.updateOne({ _id: user._id }, { failedLogins: n, lockedUntil: lock });
      }
      fail(401, 'invalid_credentials');
    }
    this.assertCanLogin(user);
    await User.updateOne({ _id: user._id }, { failedLogins: 0, $unset: { lockedUntil: 1 } });
    return { user, ...(await this.createSession(user._id, meta)) };
  }

  async resetPassword(body: unknown) {
    const b = parse(
      z.object({ phone: phoneSchema, code: z.string().length(6), password: z.string().min(8) }),
      body,
    );
    await this.checkOtp(b.phone, 'reset', b.code);
    const user: any = await User.findOne({ phone: b.phone });
    if (!user) fail(404, 'user_not_found');
    user.passwordHash = await hashPassword(b.password);
    user.failedLogins = 0;
    user.lockedUntil = undefined;
    await user.save();
    await Session.deleteMany({ userId: user._id });
    return { ok: true };
  }

  private async createSession(userId: unknown, meta: { ip?: string; ua?: string }) {
    const token = randomToken();
    const maxAgeMs = 30 * 86_400_000;
    await Session.create({
      tokenHash: sha256(token),
      userId,
      ip: meta.ip,
      ua: meta.ua,
      expiresAt: new Date(Date.now() + maxAgeMs),
    });
    return { token, maxAgeMs };
  }
}

export { audit };
