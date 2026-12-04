import { LEGAL_PAGES } from './legal-content';
import { Neighborhood, Page, Product } from './core/models';

/** Coordonnées INDICATIVES (à valider avec le référentiel officiel / OpenStreetMap). */
const NB: [string, string, string, number, number, string[]][] = [
  ['Fidjrossè', 'Cotonou', 'CTN', 6.3545, 2.3665, ['Fidjrosse', 'Fidjrossè Plage']],
  ['Haie Vive', 'Cotonou', 'CTN', 6.3655, 2.3785, ['Haie-Vive']],
  ['Cadjèhoun', 'Cotonou', 'CTN', 6.3575, 2.3895, ['Cadjehoun']],
  ['Akpakpa', 'Cotonou', 'CTN', 6.3605, 2.4445, []],
  ['Gbégamey', 'Cotonou', 'CTN', 6.3645, 2.4075, ['Gbegamey']],
  ['Ganhi', 'Cotonou', 'CTN', 6.3585, 2.4295, []],
  ['Zogbo', 'Cotonou', 'CTN', 6.3775, 2.3925, []],
  ['Agla', 'Cotonou', 'CTN', 6.3705, 2.3565, []],
  ['Jéricho', 'Cotonou', 'CTN', 6.3695, 2.4155, ['Jericho']],
  ['Godomey', 'Abomey-Calavi', 'ABC', 6.3925, 2.3445, []],
  ['Calavi Centre', 'Abomey-Calavi', 'ABC', 6.4485, 2.3555, ['Abomey-Calavi centre']],
  ['Togba', 'Abomey-Calavi', 'ABC', 6.4195, 2.3405, []],
  ['Zogbadjè', 'Abomey-Calavi', 'ABC', 6.4325, 2.3505, ['Zogbadje']],
];

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export async function seedReference() {
  for (const [name, city, cityCode, lat, lng, aliases] of NB) {
    await Neighborhood.updateOne(
      { slug: slug(name) },
      {
        slug: slug(name),
        name,
        city,
        citySlug: slug(city),
        cityCode,
        aliases,
        center: { type: 'Point', coordinates: [lng, lat] },
        description: `${name} : quartier de ${city}. Description éditoriale à rédiger.`,
      },
      { upsert: true },
    );
  }
  const products = [
    {
      code: 'boost_standard',
      type: 'boost_listing',
      name: 'Boost Standard',
      description: 'Mise en avant 7 jours',
      price: 3000,
      durationDays: 7,
    },
    {
      code: 'boost_premium',
      type: 'boost_listing',
      name: 'Boost Premium',
      description: 'Mise en avant 14 jours',
      price: 7500,
      durationDays: 14,
    },
    {
      code: 'boost_top',
      type: 'boost_listing',
      name: 'Boost Top',
      description: 'Mise en avant 30 jours',
      price: 15000,
      durationDays: 30,
    },
    {
      code: 'profile_boost',
      type: 'boost_profile',
      name: 'Profil promu',
      description: 'Profil et annonces éligibles mis en avant 30 jours',
      price: 10000,
      durationDays: 30,
    },
  ];
  for (const p of products)
    await Product.updateOne(
      { code: p.code },
      { $setOnInsert: { ...p, currency: 'XOF', country: 'BJ', active: true } },
      { upsert: true },
    );
  const pages = [
    ['cgu', "Conditions générales d'utilisation", LEGAL_PAGES['cgu'], 'legal'],
    ['confidentialite', 'Politique de confidentialité', LEGAL_PAGES['confidentialite'], 'legal'],
    ['mentions-legales', 'Mentions légales', LEGAL_PAGES['mentions-legales'], 'legal'],
    [
      'comment-ca-marche',
      'Comment ça marche',
      'Cherchez une annonce, contactez l’annonceur, visitez le bien, puis seulement ensuite décidez. La plateforme met en relation : elle ne perçoit ni loyer, ni caution, ni commission.',
      'page',
    ],
    [
      'faq',
      'Questions fréquentes',
      'Pourquoi ne faut-il jamais payer avant de visiter ? Parce que la plateforme ne peut pas vérifier un paiement fait à un tiers. Une avance en habitation ne peut pas dépasser 3 mois de loyer.',
      'page',
    ],
    ['contact', 'Contact', 'Écrivez-nous : [COORDONNÉES À FOURNIR].', 'page'],
  ];
  for (const [slugv, title, body, kind] of pages)
    await Page.updateOne(
      { slug: slugv },
      { $setOnInsert: { slug: slugv, title, body, kind, version: 1 } },
      { upsert: true },
    );
}
