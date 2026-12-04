import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res } from '@nestjs/common';
import { z } from 'zod';
import {
  Auth,
  AuthService,
  SESSION_COOKIE,
  hashPassword,
  publicUser,
  verifyPassword,
} from '../core/auth';
import {
  Favorite,
  Lead,
  Listing,
  Notification,
  Organization,
  Session,
  SupportRequest,
  User,
} from '../core/models';
import { cfg, fail, parse, rateLimit, slugify } from '../core/util';
import { normalizePhone } from '@plateforme/shared';

function setCookie(res: any, token: string, maxAge: number) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.isProd,
    maxAge,
    path: '/',
  });
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register') register(@Body() b: unknown) {
    return this.auth.register(b);
  }
  @Post('otp/send') otp(@Body() b: unknown) {
    return this.auth.requestOtp(b);
  }
  @Post('otp/verify') async verify(
    @Body() b: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const r = await this.auth.verifyOtp(b, { ip: req.ip, ua: req.headers['user-agent'] });
    setCookie(res, r.token, r.maxAgeMs);
    return { user: publicUser(r.user) };
  }
  @Post('login') async login(
    @Body() b: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const r = await this.auth.login(b, { ip: req.ip, ua: req.headers['user-agent'] });
    setCookie(res, r.token, r.maxAgeMs);
    return { user: publicUser(r.user) };
  }
  @Post('logout') @Auth('optional') async logout(
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    if (req.sessionId) await Session.deleteOne({ _id: req.sessionId });
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }
  @Post('password/reset-request') reset(@Body() b: { phone?: string; email?: string }) {
    return this.auth.requestOtp({ phone: b?.phone, email: b?.email, purpose: 'reset' });
  }
  @Post('password/reset') resetDo(@Body() b: unknown) {
    return this.auth.resetPassword(b);
  }
  @Get('me') @Auth('optional') me(@Req() req: any) {
    return { user: publicUser(req.user) ?? null };
  }
  @Get('sessions') @Auth() async sessions(@Req() req: any) {
    const list: any[] = await Session.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
    return list.map((s) => ({
      id: String(s._id),
      ua: s.ua,
      ip: s.ip,
      createdAt: s.createdAt,
      current: String(s._id) === req.sessionId,
    }));
  }
  @Delete('sessions/:id') @Auth() async revoke(@Req() req: any, @Param('id') id: string) {
    await Session.deleteOne({ _id: id, userId: req.user._id });
    return { ok: true };
  }
}

@Controller('me')
export class MeController {
  @Patch() @Auth() async update(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({
        name: z.string().min(2).max(80).optional(),
        email: z.string().email().optional(),
      }),
      body,
    );
    const u = await User.findByIdAndUpdate(req.user._id, b, { new: true });
    return { user: publicUser(u) };
  }
  @Get('preferences') @Auth() prefs(@Req() req: any) {
    return req.user.prefs ?? { email: true, sms: true };
  }
  @Patch('preferences') @Auth() async setPrefs(@Req() req: any, @Body() body: unknown) {
    const b = parse(z.object({ email: z.boolean().optional(), sms: z.boolean().optional() }), body);
    const u: any = await User.findByIdAndUpdate(
      req.user._id,
      Object.fromEntries(Object.entries(b).map(([k, v]) => [`prefs.${k}`, v])),
      { new: true },
    );
    return u.prefs;
  }

  /** Profil public choisi à la première publication (pas à l'inscription). */
  @Post('profile') @Auth() async profile(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({
        kind: z.enum(['individual', 'intermediary', 'agency', 'host']),
        displayName: z.string().min(2).max(80),
      }),
      body,
    );
    const u: any = await User.findById(req.user._id);
    if (u.profile?.kind && u.profile.kind !== b.kind) fail(409, 'profile_kind_locked');
    let slug = u.profile?.slug;
    if (!slug) {
      const base = slugify(b.displayName) || 'annonceur';
      slug = base;
      for (let i = 2; await User.exists({ 'profile.slug': slug }); i++) slug = `${base}-${i}`;
    }
    u.profile = { kind: b.kind, displayName: b.displayName, slug };
    await u.save();
    return { user: publicUser(u) };
  }

  /** Changement de mot de passe : mot de passe actuel requis ; les autres sessions sont déconnectées. */
  @Post('password') @Auth() async changePassword(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({ current: z.string().min(1), password: z.string().min(8).max(100) }),
      body,
    );
    rateLimit(`pw:${req.user._id}`, 10, 600_000);
    if (!(await verifyPassword(b.current, req.user.passwordHash))) fail(401, 'invalid_credentials');
    await User.updateOne(
      { _id: req.user._id },
      { passwordHash: await hashPassword(b.password), failedLogins: 0 },
    );
    await Session.deleteMany({ userId: req.user._id, _id: { $ne: req.sessionId } });
    return { ok: true };
  }

  /** Message au support (Aide & Support). */
  @Post('support') @Auth() async support(@Req() req: any, @Body() body: unknown) {
    const b = parse(
      z.object({ subject: z.string().min(3).max(80), message: z.string().min(10).max(2000) }),
      body,
    );
    rateLimit(`support:${req.user._id}`, 5, 3_600_000);
    const r = await SupportRequest.create({
      userId: req.user._id,
      subject: b.subject,
      message: b.message,
    });
    return { id: String(r._id) };
  }

  /** Droit d'accès : export des données personnelles. */
  @Get('export') @Auth() async export(@Req() req: any) {
    const id = req.user._id;
    const [listings, favorites, leads, notifications] = await Promise.all([
      Listing.find({ ownerId: id }).lean(),
      Favorite.find({ userId: id }).lean(),
      Lead.find({ userId: id }).lean(),
      Notification.find({ userId: id }).lean(),
    ]);
    return { user: publicUser(req.user), listings, favorites, leads, notifications };
  }

  /** Droit à l'effacement : anonymisation du compte et retrait des annonces. */
  @Delete() @Auth() async remove(
    @Req() req: any,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: any,
  ) {
    const b = parse(z.object({ password: z.string().min(1) }), body);
    rateLimit(`delete:${req.user._id}`, 5, 600_000);
    if (!(await verifyPassword(b.password, req.user.passwordHash)))
      fail(401, 'invalid_credentials');
    const id = req.user._id;
    await Listing.updateMany({ ownerId: id }, { status: 'removed' });
    await Session.deleteMany({ userId: id });
    await User.updateOne(
      { _id: id },
      {
        deletedAt: new Date(),
        phone: `deleted:${id}`,
        name: 'Compte supprimé',
        $unset: { email: 1, passwordHash: 1, 'profile.displayName': 1 },
      },
    );
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }
}

@Controller('organizations')
export class OrganizationsController {
  @Post() @Auth() async create(@Req() req: any, @Body() body: unknown) {
    const b = parse(z.object({ name: z.string().min(2).max(80) }), body);
    let slug = slugify(b.name);
    for (let i = 2; await Organization.exists({ slug }); i++) slug = `${slugify(b.name)}-${i}`;
    const org = await Organization.create({
      name: b.name,
      slug,
      members: [{ userId: req.user._id, role: 'org_owner' }],
    });
    return org;
  }
  @Get() @Auth() mine(@Req() req: any) {
    return Organization.find({ 'members.userId': req.user._id }).lean();
  }
  @Post(':id/members') @Auth() async addMember(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({ phone: z.string(), role: z.enum(['org_admin', 'org_agent']) }),
      body,
    );
    const org: any = await Organization.findById(id);
    const me = org?.members.find((m: any) => String(m.userId) === String(req.user._id));
    if (!org || !me || !['org_owner', 'org_admin'].includes(me.role)) fail(403, 'forbidden');
    const p = normalizePhone(b.phone);
    if (!p.ok) fail(400, 'invalid_phone');
    const user: any = await User.findOne({ phone: (p as any).e164 });
    if (!user) fail(404, 'user_not_found');
    if (!org.members.some((m: any) => String(m.userId) === String(user._id))) {
      org.members.push({ userId: user._id, role: b.role });
      await org.save();
    }
    return org;
  }
  @Delete(':id/members/:userId') @Auth() async removeMember(
    @Req() req: any,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ) {
    const org: any = await Organization.findById(id);
    const me = org?.members.find((m: any) => String(m.userId) === String(req.user._id));
    if (!org || !me || me.role !== 'org_owner') fail(403, 'forbidden');
    org.members = org.members.filter(
      (m: any) => String(m.userId) !== userId || m.role === 'org_owner',
    );
    await org.save();
    return org;
  }
}
