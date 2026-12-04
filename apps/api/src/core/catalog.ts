/** Catalogue par configuration : ajouter une catégorie = ajouter une entrée ici (puis, plus tard, en base). */
export interface AttributeDef {
  code: string;
  label: string;
  type: 'number' | 'boolean' | 'list';
  required?: boolean;
  filterable?: boolean;
  options?: string[];
  unit?: string;
}
export interface CategoryDef {
  code: string;
  name: string;
  phase: 1 | 2 | 3;
  types: { code: string; name: string }[];
  attributes: AttributeDef[];
  periods: string[];
}

const housingAttrs: AttributeDef[] = [
  { code: 'bedrooms', label: 'Chambres', type: 'number', required: true, filterable: true },
  { code: 'bathrooms', label: 'Douches / WC', type: 'number', filterable: true },
  { code: 'area', label: 'Surface', type: 'number', unit: 'm²' },
  { code: 'furnished', label: 'Meublé', type: 'boolean', filterable: true },
  { code: 'water', label: 'Eau (SONEB) disponible', type: 'boolean' },
  { code: 'electricity', label: 'Électricité (compteur individuel)', type: 'boolean' },
  { code: 'fenced', label: 'Clôturé / sécurisé', type: 'boolean' },
];

const stayAttrs: AttributeDef[] = [
  { code: 'bedrooms', label: 'Chambres', type: 'number', required: true, filterable: true },
  { code: 'bathrooms', label: 'Douches / WC', type: 'number', filterable: true },
  { code: 'area', label: 'Surface', type: 'number', unit: 'm²' },
  { code: 'wifi', label: 'Wi-Fi', type: 'boolean', filterable: true },
  { code: 'ac', label: 'Climatisation', type: 'boolean', filterable: true },
  { code: 'kitchen', label: 'Cuisine équipée', type: 'boolean' },
  { code: 'parking', label: 'Parking', type: 'boolean' },
  { code: 'water', label: 'Eau disponible', type: 'boolean' },
  { code: 'electricity', label: 'Électricité (groupe électrogène ou compteur)', type: 'boolean' },
];

export const CATALOG: CategoryDef[] = [
  {
    code: 'housing',
    name: 'Logement',
    phase: 1,
    periods: ['month'],
    attributes: housingAttrs,
    types: [
      { code: 'apartment', name: 'Appartement' },
      { code: 'studio', name: 'Studio' },
      { code: 'house', name: 'Maison' },
      { code: 'villa', name: 'Villa' },
      { code: 'duplex', name: 'Duplex' },
      { code: 'entree_coucher', name: 'Entrée-couchée' },
      { code: 'chambre_salon', name: 'Chambre-salon' },
    ],
  },
  {
    code: 'room_coliving',
    name: 'Chambre et colocation',
    phase: 1,
    periods: ['month'],
    attributes: housingAttrs.filter((a) =>
      ['bathrooms', 'furnished', 'water', 'electricity'].includes(a.code),
    ),
    types: [
      { code: 'room', name: 'Chambre individuelle' },
      { code: 'coliving_room', name: 'Chambre en colocation' },
      { code: 'coliving_spot', name: 'Place en colocation' },
    ],
  },
  {
    code: 'short_stay',
    name: 'Courte durée',
    phase: 1,
    periods: ['day'],
    attributes: stayAttrs,
    types: [
      { code: 'short_apartment', name: 'Appartement meublé' },
      { code: 'short_studio', name: 'Studio meublé' },
      { code: 'short_room', name: 'Chambre meublée' },
      { code: 'short_villa', name: 'Villa / maison meublée' },
    ],
  },
];

export const getCategory = (code: string) => CATALOG.find((c) => c.code === code && c.phase === 1);
