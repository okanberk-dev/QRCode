// The staff privacy notice with this business as data controller (CLAUDE.md §68).
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { loadLoyaltyLegal } from '@/lib/legal/loyalty-legal';
import { renderLegalContentWithToc } from '@/lib/legal/render';
import { readLoyaltyPortal } from '@/lib/loyalty-portal';
import { pickPublicLocale } from '@/lib/public-locale';
import { loadDoor } from '../../_lib/door';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const door = await loadDoor((await params).slug);
  return { title: { absolute: door ? `Aydınlatma metni | ${door.business.name}` : 'Buaze' } };
}

export default async function StaffNoticePage({ params, searchParams }: PageProps) {
  const door = await loadDoor((await params).slug);
  if (!door) notFound();
  const locale = pickPublicLocale((await searchParams).lang, (await headers()).get('accept-language'));
  const business = await prisma.restaurant.findUniqueOrThrow({
    where: { id: door.business.id },
    select: { name: true, address: true, city: true, phone: true, loyaltyProgram: { select: { portal: true } } },
  });
  const doc = await loadLoyaltyLegal('mesai-aydinlatma', locale, {
    name: business.name,
    address: [business.address, business.city].filter(Boolean).join(', ') || null,
    phone: business.phone,
    // The registered name and address, when the owner entered them for the loyalty card.
    portal: readLoyaltyPortal(business.loyaltyProgram?.portal ?? null),
  });
  const { blocks } = renderLegalContentWithToc(doc.content, locale);
  return (
    <div className="ms-page" lang={locale}>
      <main className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-5 sm:px-6">
        <a className="ms-link" href={`/mesai/${door.business.slug}${locale === 'en' ? '?lang=en' : ''}`}>
          {door.business.name}
        </a>
        <h1 className="mt-4 text-[28px] leading-[1.15] sm:text-[34px]">{doc.title}</h1>
        <p className="mt-3 text-[15px] leading-[1.6] text-[var(--ms-muted)]">{doc.description}</p>
        <article className="prose-legal mt-7 rounded-[28px] bg-white p-5 sm:p-8">{blocks}</article>
      </main>
    </div>
  );
}
