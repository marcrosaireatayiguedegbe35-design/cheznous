/**
 * Charge uniquement les données de référence (quartiers, produits, pages) :
 * aucun compte ni annonce de démonstration.
 *
 *   MONGODB_URI='mongodb+srv://…' pnpm --filter @plateforme/api seed:reference
 */
import mongoose from 'mongoose';
import { seedReference } from './seed-reference';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI est requis');
  await mongoose.connect(uri);
  await seedReference();
  console.log('Données de référence chargées.');
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
