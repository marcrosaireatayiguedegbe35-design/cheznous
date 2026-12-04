import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Controller, Get, Inject, Param, Post, Req, Res } from '@nestjs/common';
import { MEDIA_STORAGE_PROVIDER, type MediaStorageProvider } from '../adapters/adapters';
import { formatMoney } from '@plateforme/shared';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { Auth } from '../core/auth';
import { AnalyticsEvent, Listing, Neighborhood, ShareLink } from '../core/models';
import { cfg, fail, randomToken, track } from '../core/util';

const FORMATS: Record<string, { w: number; h: number }> = {
  square: { w: 1080, h: 1080 },
  story: { w: 1080, h: 1920 },
  landscape: { w: 1200, h: 630 },
};
const CHANNELS = ['whatsapp', 'facebook', 'tiktok', 'sms', 'copy'];
const esc = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
  );

async function photoDataUri(
  url: string | undefined,
  w: number,
  h: number,
  storage?: MediaStorageProvider,
): Promise<string | null> {
  let input: Buffer | null = null;
  if (url?.startsWith('/media/')) {
    const file = join(cfg.uploadDir, basename(url));
    if (existsSync(file)) input = readFileSync(file);
  } else if (url && storage?.ownsUrl?.(url)) {
    // Seulement l'hôte de NOTRE compte d'images (pas d'URL arbitraire : protection SSRF).
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (res?.ok) input = Buffer.from(await res.arrayBuffer());
  }
  if (!input) return null;
  const jpg = await sharp(input).resize(w, h, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer();
  return `data:image/jpeg;base64,${jpg.toString('base64')}`;
}

@Controller()
export class ShareController {
  constructor(@Inject(MEDIA_STORAGE_PROVIDER) private readonly storage: MediaStorageProvider) {}

  private async load(idOrRef: string) {
    const l: any = /^[a-f0-9]{24}$/.test(idOrRef)
      ? await Listing.findById(idOrRef)
      : await Listing.findOne({ ref: idOrRef });
    if (!l || l.status !== 'published') fail(404, 'listing_not_found');
    return l;
  }

  /** Kit de partage : liens traçables par canal, textes prêts à copier, visuels. */
  @Post('listings/:id/share-kit') @Auth() async kit(@Param('id') id: string, @Req() req: any) {
    const l = await this.load(id);
    const nb: any = await Neighborhood.findOne({ slug: l.neighborhoodSlug }).lean();
    const links: Record<string, string> = {};
    for (const channel of CHANNELS) {
      let s: any = await ShareLink.findOne({ listingId: l._id, channel });
      if (!s) s = await ShareLink.create({ listingId: l._id, channel, code: randomToken(4) });
      links[channel] = `${cfg.webUrl}/s/${s.code}`;
    }
    const price = `${formatMoney(l.price)}/mois`;
    const feat = [
      l.attributes?.bedrooms ? `${l.attributes.bedrooms} ch.` : null,
      l.attributes?.furnished ? 'meublé' : null,
    ]
      .filter(Boolean)
      .join(', ');
    const base = `${l.title} — ${nb?.name ?? l.city} — ${price}${feat ? ` (${feat})` : ''}. Réf. ${l.ref}`;
    await track('share_generated', { userId: req.user._id }, { ref: l.ref });
    return {
      links,
      texts: {
        whatsapp: `🏠 ${base}\nVoir l'annonce : ${links.whatsapp}\nNe payez jamais avant d'avoir visité le bien.`,
        facebook: `${base}\n${links.facebook}`,
        tiktok: `${l.title} à ${nb?.name ?? l.city} · ${price}\nLien en bio / ${links.tiktok}`,
        sms: `${base} ${links.sms}`,
      },
      visuals: Object.keys(FORMATS).map((f) => ({
        format: f,
        url: `/api/v1/listings/${l.ref}/visual/${f}.png`,
        svg: `/api/v1/listings/${l.ref}/visual/${f}.svg`,
      })),
    };
  }

  @Get('listings/:ref/visual/:file') async visual(
    @Param('ref') ref: string,
    @Param('file') file: string,
    @Res() res: any,
  ) {
    const [format, ext] = file.split('.');
    const dim = FORMATS[format ?? ''];
    if (!dim || !['png', 'svg'].includes(ext ?? '')) fail(404, 'format_not_found');
    const l = await this.load(ref);
    const nb: any = await Neighborhood.findOne({ slug: l.neighborhoodSlug }).lean();
    const { w, h } = dim;
    const photo = await photoDataUri(l.photos?.[0]?.url, w, h, this.storage);
    const link = `${cfg.webUrl}/fr/annonce/${l.ref}`;
    const qr = await QRCode.toDataURL(link, { margin: 1, width: 240 });
    const qrSize = Math.round(Math.min(w, h) * 0.2);
    const pad = Math.round(w * 0.05);
    const fs = Math.round(w * 0.06);
    const feat = [
      l.attributes?.bedrooms ? `${l.attributes.bedrooms} chambre(s)` : null,
      l.attributes?.furnished ? 'Meublé' : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="${w}" height="${h}" fill="#334155"/>
${photo ? `<image href="${photo}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>` : ''}
<rect y="${h * 0.45}" width="${w}" height="${h * 0.55}" fill="#000" fill-opacity="0.62"/>
<text x="${pad}" y="${h - pad - qrSize - fs * 2.6}" font-family="sans-serif" font-size="${fs}" font-weight="700" fill="#fff">${esc(formatMoney(l.price))} / mois</text>
<text x="${pad}" y="${h - pad - qrSize - fs * 1.4}" font-family="sans-serif" font-size="${fs * 0.6}" fill="#fff">${esc(nb?.name ?? l.city ?? '')}</text>
<text x="${pad}" y="${h - pad - qrSize - fs * 0.5}" font-family="sans-serif" font-size="${fs * 0.5}" fill="#e2e8f0">${esc(feat)}</text>
<text x="${pad}" y="${h - pad - qrSize * 0.35}" font-family="sans-serif" font-size="${fs * 0.45}" fill="#e2e8f0">Réf. ${esc(l.ref)}</text>
<text x="${pad}" y="${h - pad}" font-family="sans-serif" font-size="${fs * 0.45}" font-weight="700" fill="#5eead4">Chez Nous</text>
<image href="${qr}" x="${w - pad - qrSize}" y="${h - pad - qrSize}" width="${qrSize}" height="${qrSize}"/>
</svg>`;
    if (ext === 'svg') {
      res.type('image/svg+xml').send(svg);
      return;
    }
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    res.type('image/png').set('Cache-Control', 'public, max-age=300').send(png);
  }

  /** Lien court traçable. */
  @Get('s/:code') async short(@Param('code') code: string, @Res() res: any) {
    const s: any = await ShareLink.findOneAndUpdate({ code }, { $inc: { clicks: 1 } });
    if (!s) fail(404, 'link_not_found');
    const l: any = await Listing.findById(s.listingId).lean();
    await AnalyticsEvent.create({
      type: 'share_link_clicked',
      props: { channel: s.channel, ref: l?.ref },
    });
    res.redirect(302, `${cfg.webUrl}/fr/annonce/${l?.ref ?? ''}?src=share-${s.channel}`);
  }
}
