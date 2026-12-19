import { permanentRedirect } from 'next/navigation';

// The old magazine-style menu that lived here was one of the retired menu
// designs (2026-12: every menu renders the design chosen in Menu Studio at
// /menu/[slug]). Old links and printed QR codes keep working.
export default async function LegacyMenuRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') query.set(key, value);
  }
  const qs = query.toString();
  permanentRedirect(`/menu/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`);
}
