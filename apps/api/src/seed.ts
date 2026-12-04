import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { hashPassword } from './core/auth';
import { Listing, Neighborhood, User } from './core/models';
import { approximateLocation, cfg } from './core/util';
import { perceptualHash } from './modules/media.controller';
import { seedReference } from './seed-reference';

const PASSWORD = process.env.SEED_PASSWORD ?? 'Demo#2026pass'; // mot de passe de DÉVELOPPEMENT uniquement

async function placeholder(i: number) {
  mkdirSync(cfg.uploadDir, { recursive: true });
  const warm = (i * 37) % 60; // variation de teinte du ciel
  const w = 300 + (i % 4) * 60; // largeur de la maison
  const x = 420 - w / 2;
  const lit = (cx: number, cy: number) =>
    `<rect x="${cx}" y="${cy}" width="70" height="90" fill="#ffd89a"/>`;
  const windows = Array.from(
    { length: Math.floor(w / 100) },
    (_, k) => lit(x + 30 + k * 100, 470) + lit(x + 30 + k * 100, 340),
  ).join('');
  const trees = [90, 1010, 1100]
    .map(
      (tx, k) =>
        `<rect x="${tx - 6}" y="560" width="12" height="90" fill="#1c2a24"/><circle cx="${tx}" cy="${520 - k * 10}" r="${70 - k * 8}" fill="#143528"/>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${225 - warm},45%,18%)"/><stop offset="0.55" stop-color="hsl(${18 + warm / 2},70%,55%)"/><stop offset="1" stop-color="hsl(${35 + warm / 3},80%,70%)"/></linearGradient>
<linearGradient id="pool" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fd6d0"/><stop offset="1" stop-color="#1c8f9a"/></linearGradient>
</defs>
<rect width="1200" height="800" fill="url(#sky)"/>
<rect y="620" width="1200" height="180" fill="#16251f"/>
<rect x="${x}" y="300" width="${w}" height="300" fill="#2b3a40"/>
<rect x="${x - 30}" y="285" width="${w + 60}" height="28" fill="#0f1a1e"/>
<rect x="${x + w * 0.55}" y="215" width="${w * 0.45}" height="86" fill="#34464d"/>
<rect x="${x + w * 0.55 - 20}" y="204" width="${w * 0.45 + 40}" height="18" fill="#0f1a1e"/>
${windows}
<rect x="${x + w * 0.62}" y="238" width="60" height="50" fill="#ffd89a"/>
<rect x="150" y="640" width="${540 + w / 2}" height="90" rx="10" fill="url(#pool)" opacity="0.92"/>
<rect x="${x}" y="600" width="${w}" height="20" fill="#e6a94d" opacity="0.55"/>
${trees}
<text x="40" y="770" font-size="34" font-family="sans-serif" fill="#ffffff" fill-opacity="0.8">[DÉMO] image fictive</text>
</svg>`;
  const buf = await sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
  const thumb = await sharp(buf).resize(400).webp().toBuffer();
  writeFileSync(join(cfg.uploadDir, `demo-${i}.webp`), buf);
  writeFileSync(join(cfg.uploadDir, `demo-${i}_t.webp`), thumb);
  return {
    url: `/media/demo-${i}.webp`,
    thumbUrl: `/media/demo-${i}_t.webp`,
    hash: await perceptualHash(buf),
  };
}

async function user(phone: string, name: string, extra: any = {}) {
  return User.findOneAndUpdate(
    { phone },
    {
      phone,
      name,
      passwordHash: await hashPassword(PASSWORD),
      status: 'active',
      phoneVerifiedAt: new Date(),
      termsVersion: 'seed',
      termsAcceptedAt: new Date(),
      ...extra,
    },
    { upsert: true, new: true },
  );
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI!);
  await seedReference();
  const staff: [string, string, string][] = [
    ['+2290190000001', 'Admin Général', 'super_admin'],
    ['+2290190000002', 'Modérateur Démo', 'moderator'],
    ['+2290190000003', 'Finance Démo', 'finance'],
    ['+2290190000004', 'Éditeur Démo', 'content_editor'],
    ['+2290190000005', 'Support Démo', 'support'],
  ];
  for (const [p, n, r] of staff) await user(p, n, { staffRole: r });
  const owners = [
    await user('+2290190000011', '[DÉMO] Particulier', {
      profile: { kind: 'individual', displayName: '[DÉMO] Particulier', slug: 'demo-particulier' },
    }),
    await user('+2290190000012', '[DÉMO] Intermédiaire', {
      profile: {
        kind: 'intermediary',
        displayName: '[DÉMO] Intermédiaire',
        slug: 'demo-intermediaire',
      },
    }),
    await user('+2290190000013', '[DÉMO] Agence', {
      profile: { kind: 'agency', displayName: '[DÉMO] Agence Calavi', slug: 'demo-agence' },
      identity: { verifiedAt: new Date(), docType: 'CNI', last4: '1234' },
    }),
  ];
  const photos = await Promise.all(Array.from({ length: 8 }, (_, i) => placeholder(i)));
  const nbs: any[] = await Neighborhood.find().lean();
  const types: [string, string, number, number][] = [
    ['housing', 'apartment', 3, 120000],
    ['housing', 'studio', 1, 55000],
    ['housing', 'chambre_salon', 1, 40000],
    ['housing', 'house', 4, 250000],
    ['housing', 'villa', 5, 450000],
    ['housing', 'entree_coucher', 1, 25000],
    ['room_coliving', 'room', 1, 30000],
    ['room_coliving', 'coliving_room', 1, 35000],
  ];
  await Listing.deleteMany({ title: /^\[DÉMO\]/ });
  for (let i = 0; i < 24; i++) {
    const nb = nbs[i % nbs.length];
    const [category, propertyType, bedrooms, price] = types[i % types.length]!;
    const owner = owners[i % 3]!;
    const exact = {
      lat: nb.center.coordinates[1] + (i % 5) * 0.0007,
      lng: nb.center.coordinates[0] + (i % 4) * 0.0007,
    };
    const a = approximateLocation(exact, `demo-${i}`, 300);
    const now = new Date(Date.now() - (i % 12) * 86_400_000);
    await Listing.create({
      ref: `${nb.cityCode}-D${String(i).padStart(4, '0')}`.slice(0, 9).replace(/[^A-Z0-9-]/g, 'X'),
      ownerId: owner._id,
      ownerKind: (owner as any).profile.kind,
      category,
      propertyType,
      title: `[DÉMO] ${propertyType === 'room' ? 'Chambre' : 'Logement'} ${bedrooms} pièce(s) à ${nb.name}`,
      description:
        'Annonce fictive de démonstration. Quartier calme, accès facile. Photos fictives.',
      price: price + (i % 6) * 5000,
      period: 'month',
      advanceMonths: (i % 3) + 1,
      fees:
        (owner as any).profile.kind === 'intermediary'
          ? { visitFee: { free: false, amount: 2000 }, commission: { none: false, months: 1 } }
          : undefined,
      neighborhoodSlug: nb.slug,
      city: nb.city,
      citySlug: nb.citySlug,
      exactLocation: { type: 'Point', coordinates: [exact.lng, exact.lat] },
      mapsUrl: `https://www.google.com/maps?q=${exact.lat},${exact.lng}`,
      publicLocation: { type: 'Point', coordinates: [a.lng, a.lat] },
      attributes: {
        bedrooms,
        bathrooms: 1,
        furnished: i % 4 === 0,
        water: true,
        electricity: true,
      },
      coliving:
        category === 'room_coliving' && propertyType !== 'room'
          ? { housingGender: 'mixed', status: 'any', smoker: 'no', pets: 'no' }
          : undefined,
      photos: [0, 1, 2].map((k) => ({ ...photos[(i + k) % 8]!, order: k })),
      status: 'published',
      verificationLevel: (owner as any).identity?.verifiedAt ? 2 : 1,
      publishedAt: now,
      lastConfirmedAt: now,
      expiresAt: new Date(now.getTime() + 30 * 86_400_000),
    });
  }
  // Courte durée : matinée, soirée, journée et forfaits (annonces fictives)
  const host = await user('+2290190000014', '[DÉMO] Hôte meublé', {
    profile: { kind: 'host', displayName: '[DÉMO] Hôte Calavi', slug: 'demo-hote' },
  });
  const stayTypes: [string, number, number, number][] = [
    ['short_apartment', 2, 18000, 4],
    ['short_studio', 1, 12000, 2],
    ['short_villa', 4, 45000, 8],
    ['short_apartment', 3, 25000, 6],
    ['short_room', 1, 8000, 2],
    ['short_studio', 1, 15000, 3],
  ];
  const tomorrow = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  for (let i = 0; i < stayTypes.length; i++) {
    const [propertyType, bedrooms, day, maxGuests] = stayTypes[i]!;
    const nb = nbs[(i * 2 + 1) % nbs.length];
    const exact = {
      lat: nb.center.coordinates[1] + i * 0.0006,
      lng: nb.center.coordinates[0] + i * 0.0005,
    };
    const a = approximateLocation(exact, `demo-stay-${i}`, 300);
    const now = new Date(Date.now() - (i % 5) * 86_400_000);
    const rates = [
      {
        code: 'morning',
        price: Math.round((day * 0.45) / 500) * 500,
        start: '08:00',
        end: '13:00',
      },
      {
        code: 'evening',
        price: Math.round((day * 0.55) / 500) * 500,
        start: '18:00',
        end: '23:00',
      },
      { code: 'day', price: day },
      { code: 'package', days: 2, price: Math.round((day * 1.8) / 500) * 500 },
      { code: 'package', days: 3, price: Math.round((day * 2.5) / 500) * 500 },
    ];
    await Listing.create({
      ref: `${nb.cityCode}-S${String(i).padStart(4, '0')}`,
      ownerId: host._id,
      ownerKind: 'host',
      category: 'short_stay',
      propertyType,
      title: `[DÉMO] ${propertyType === 'short_room' ? 'Chambre meublée' : 'Meublé'} ${bedrooms} pièce(s) à ${nb.name}`,
      description:
        'Annonce fictive de démonstration : logement meublé loué à la matinée, à la soirée, à la journée ou en forfait.',
      price: Math.min(...rates.map((r) => r.price)),
      period: 'day',
      neighborhoodSlug: nb.slug,
      city: nb.city,
      citySlug: nb.citySlug,
      exactLocation: { type: 'Point', coordinates: [exact.lng, exact.lat] },
      mapsUrl: `https://www.google.com/maps?q=${exact.lat},${exact.lng}`,
      publicLocation: { type: 'Point', coordinates: [a.lng, a.lat] },
      attributes: {
        bedrooms,
        bathrooms: 1,
        furnished: true,
        wifi: true,
        ac: i % 2 === 0,
        kitchen: true,
        parking: i % 3 === 0,
        water: true,
        electricity: true,
      },
      stay: { rates, maxGuests, blockedDates: [tomorrow(3 + i), tomorrow(4 + i)] },
      photos: [0, 1, 2].map((k) => ({ ...photos[(i + k + 3) % 8]!, order: k })),
      status: 'published',
      verificationLevel: 1,
      publishedAt: now,
      lastConfirmedAt: now,
      expiresAt: new Date(now.getTime() + 30 * 86_400_000),
    });
  }
  console.log(`Seed terminé. Comptes de développement (mot de passe : ${PASSWORD})`);
  console.log(staff.map(([p, , r]) => `  ${r}: ${p}`).join('\n'));
  console.log(
    '  annonceurs démo: +2290190000011 (particulier), +2290190000012 (intermédiaire), +2290190000013 (agence)',
  );
  await mongoose.disconnect();
}

void main();
