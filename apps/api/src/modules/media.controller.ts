import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Body, Controller, Inject, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { z } from 'zod';
import { MEDIA_STORAGE_PROVIDER, type MediaStorageProvider } from '../adapters/adapters';
import { FileInterceptor } from '@nestjs/platform-express';
import sharp from 'sharp';
import { Auth } from '../core/auth';
import { cfg, fail, parse, rateLimit } from '../core/util';

/** Empreinte perceptuelle 64 bits (aHash) : détecte la réutilisation d'une photo. */
export async function perceptualHash(input: Buffer): Promise<string> {
  const raw = await sharp(input).greyscale().resize(8, 8, { fit: 'fill' }).raw().toBuffer();
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    let n = 0;
    for (let j = 0; j < 4; j++) n = (n << 1) | (raw[i + j]! >= mean ? 1 : 0);
    hex += n.toString(16);
  }
  return hex;
}
export function hammingHex(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

@Controller('media')
export class MediaController {
  constructor(@Inject(MEDIA_STORAGE_PROVIDER) private readonly storage: MediaStorageProvider) {}

  /**
   * Étape 1 de l'envoi direct : l'API signe la demande (le secret reste côté serveur).
   * Avec le stockage local, le client utilise POST /media/upload.
   */
  @Post('sign') @Auth() async sign(@Req() req: any) {
    if (this.storage.kind !== 'direct') return { provider: 'local' };
    rateLimit(`media-sign:${req.user._id}`, 60, 3_600_000);
    const folder = `plateforme/listings/${req.user._id}`;
    const { uploadUrl, ...fields } = await this.storage.createUploadSignature({ folder });
    return { provider: 'cloudinary', uploadUrl, fields };
  }

  /**
   * Étape 2 : le navigateur a envoyé le fichier au service d'images ; on enregistre la photo.
   * Le public_id doit appartenir au dossier de l'utilisateur ; l'empreinte perceptuelle est calculée
   * côté serveur sur une petite version livrée par le service (la photo doit donc exister).
   */
  @Post('register') @Auth() async register(@Req() req: any, @Body() body: unknown) {
    if (this.storage.kind !== 'direct') fail(400, 'direct_upload_disabled');
    const { publicId } = parse(z.object({ publicId: z.string().max(200) }), body);
    const prefix = `plateforme/listings/${req.user._id}/`;
    if (
      !publicId.startsWith(prefix) ||
      !/^[A-Za-z0-9/_-]+$/.test(publicId) ||
      publicId.includes('..')
    ) {
      fail(403, 'forbidden_public_id');
    }
    const res = await fetch(this.storage.hashSourceUrl!(publicId), {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) fail(422, 'asset_not_found');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) fail(422, 'asset_too_large');
    let hash: string;
    try {
      hash = await perceptualHash(buf);
    } catch {
      return fail(415, 'unsupported_media');
    }
    return {
      url: this.storage.getUrl(publicId, { width: 1200 }),
      thumbUrl: this.storage.getUrl(publicId, { width: 400 }),
      hash,
      publicId,
    };
  }

  /**
   * Stockage local de développement (adaptateur « fake »). L'implémentation Cloudinary
   * sera écrite d'après la documentation officielle (envoi signé direct depuis le navigateur).
   */
  @Post('upload')
  @Auth()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) fail(400, 'file_required');
    let meta;
    try {
      meta = await sharp(file.buffer).metadata(); // type RÉEL, pas l'extension
    } catch {
      return fail(415, 'unsupported_media');
    }
    if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) fail(415, 'unsupported_media');
    const id = randomUUID();
    mkdirSync(cfg.uploadDir, { recursive: true });
    // Réencodage : supprime EXIF/GPS et tout contenu embarqué.
    const main = await sharp(file.buffer)
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    const thumb = await sharp(file.buffer)
      .rotate()
      .resize(400, 400, { fit: 'inside' })
      .webp({ quality: 70 })
      .toBuffer();
    writeFileSync(join(cfg.uploadDir, `${id}.webp`), main);
    writeFileSync(join(cfg.uploadDir, `${id}_t.webp`), thumb);
    return {
      url: `/media/${id}.webp`,
      thumbUrl: `/media/${id}_t.webp`,
      hash: await perceptualHash(main),
    };
  }
}
