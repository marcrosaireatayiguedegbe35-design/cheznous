import { redirect } from 'next/navigation';

// Ancienne adresse : les favoris et demandes ont désormais leurs propres écrans.
export default function Legacy() {
  redirect('/fr/favoris');
}
