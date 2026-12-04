/**
 * Crée (ou met à jour) des comptes super administrateurs.
 *
 *   MONGODB_URI='mongodb+srv://…' ADMIN_PASSWORD='…' \
 *     pnpm --filter @plateforme/api create-admin 0147880143 0153910318
 *
 * Le mot de passe est lu dans l'environnement : il n'est jamais écrit dans le dépôt.
 */
import mongoose from 'mongoose';
import { normalizePhone } from '@plateforme/shared';
import { hashPassword } from './core/auth';
import { User } from './core/models';

async function main() {
  const uri = process.env.MONGODB_URI;
  const password = process.env.ADMIN_PASSWORD;
  const phones = process.argv.slice(2);
  if (!uri) throw new Error('MONGODB_URI est requis');
  if (!password) throw new Error('ADMIN_PASSWORD est requis');
  if (phones.length === 0) throw new Error('Indiquez au moins un numéro de téléphone');

  await mongoose.connect(uri);
  const passwordHash = await hashPassword(password);
  for (const [i, raw] of phones.entries()) {
    const n = normalizePhone(raw);
    if (!n.ok) throw new Error(`Numéro invalide : ${raw}`);
    await User.findOneAndUpdate(
      { phone: n.e164 },
      {
        phone: n.e164,
        name: `Administrateur ${i + 1}`,
        passwordHash,
        status: 'active',
        phoneVerifiedAt: new Date(),
        termsVersion: 'admin',
        termsAcceptedAt: new Date(),
        staffRole: 'super_admin',
      },
      { upsert: true, new: true },
    );
    console.log(`Compte super_admin prêt : ${n.e164}`);
  }
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
