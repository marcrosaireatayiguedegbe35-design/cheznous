/** Indicateur de chargement centré (remplace l'ancienne page blanche « … »). */
export function PageLoading() {
  return (
    <main className="page-loading" aria-busy="true" aria-label="Chargement">
      <i aria-hidden="true" />
    </main>
  );
}
