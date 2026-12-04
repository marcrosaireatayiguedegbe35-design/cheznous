import { CloudinaryMediaStorage, signCloudinaryParams } from './cloudinary';

describe('Cloudinary : signature (exemples de la documentation officielle)', () => {
  it('exemple 1 : seul timestamp', () => {
    expect(signCloudinaryParams({ timestamp: 1315060510 }, 'abcd')).toBe(
      'a21ad0f63beb4de2e5575204b79ab90bffb02c10',
    );
  });
  it('exemple 2 : public_id, eager, timestamp (tri alphabétique)', () => {
    expect(
      signCloudinaryParams(
        {
          timestamp: 1315060510,
          public_id: 'sample_image',
          eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
          file: 'ignoré',
          api_key: 'ignoré',
          resource_type: 'ignoré',
          cloud_name: 'ignoré',
        },
        'abcd',
      ),
    ).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });
});

describe('CloudinaryMediaStorage', () => {
  const env = {
    CLOUDINARY_CLOUD_NAME: 'demo',
    CLOUDINARY_API_KEY: '123',
    CLOUDINARY_API_SECRET: 'secret',
  };
  it('exige la configuration', () => {
    expect(() => new CloudinaryMediaStorage({})).toThrow();
  });
  it("signe l'envoi sans exposer le secret et impose les formats", async () => {
    const s = new CloudinaryMediaStorage(env);
    const sig: any = await s.createUploadSignature({ folder: 'plateforme/listings/u1' });
    expect(JSON.stringify(sig)).not.toContain('secret');
    expect(sig.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo/image/upload');
    expect(sig.public_id).toMatch(/^plateforme\/listings\/u1\/[0-9a-f-]{36}$/);
    expect(sig.allowed_formats).toBe('jpg,png,webp');
    expect(sig.signature).toBe(
      signCloudinaryParams(
        { allowed_formats: 'jpg,png,webp', public_id: sig.public_id, timestamp: sig.timestamp },
        'secret',
      ),
    );
  });
  it('construit les URLs de livraison (format et compression automatiques)', () => {
    const s = new CloudinaryMediaStorage(env);
    expect(s.getUrl('a/b', { width: 400 })).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_400/a/b',
    );
    expect(s.ownsUrl('https://res.cloudinary.com/demo/image/upload/x')).toBe(true);
    expect(s.ownsUrl('https://res.cloudinary.com/autre/image/upload/x')).toBe(false);
    expect(s.ownsUrl('http://169.254.169.254/')).toBe(false);
  });
});
