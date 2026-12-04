import { t } from '../../../lib/i18n';

export default function Availability({ searchParams }: { searchParams: { r?: string } }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">{t(`availability.${searchParams.r ?? 'yes'}`)}</h1>
    </main>
  );
}
