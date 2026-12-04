import { api } from './api';

export type Photo = { url: string; thumbUrl?: string; hash: string; publicId?: string };

/**
 * Envoie une photo : directement vers le service d'images (envoi signé par l'API) ou, en
 * développement, via l'API. Chaque photo est réessayée jusqu'à 3 fois en cas de coupure réseau.
 */
export async function uploadPhoto(blob: Blob): Promise<Photo> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const sign = await api<any>('/media/sign', { body: {} });
      if (sign.provider === 'cloudinary') {
        const fd = new FormData();
        for (const [k, v] of Object.entries(sign.fields)) fd.append(k, String(v));
        fd.append('file', blob, 'photo.jpg');
        const res = await fetch(sign.uploadUrl, { method: 'POST', body: fd });
        if (!res.ok) throw new Error(`upload_failed_${res.status}`);
        return await api<Photo>('/media/register', { body: { publicId: sign.fields.public_id } });
      }
      const fd = new FormData();
      fd.append('file', blob, 'photo.jpg');
      return await api<Photo>('/media/upload', { formData: fd });
    } catch (e: any) {
      last = e;
      if (e?.status && e.status < 500) throw e; // erreur de validation : inutile de réessayer
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw last;
}
