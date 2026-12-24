// A business's own loyalty legal text (CLAUDE.md §61): membership terms or
// privacy notice with the business as data controller. Same renderer as
// the site's legal pages, in the frame of the business's customer pages.
import { ChevronLeft } from 'lucide-react';
import { renderLegalContentWithToc } from '@/lib/legal/render';
import { loadLoyaltyLegal } from '@/lib/legal/loyalty-legal';
import type { PublicLoyaltyProgram } from '@/lib/loyalty-server';
import { readLoyaltyPortal } from '@/lib/loyalty-portal';
import BusinessRow from '@/components/loyalty/customer/BusinessRow';
import { CustomerPage } from '@/components/loyalty/customer/pieces';
import { portalStyle } from '@/components/loyalty/portal-style';

export default async function BusinessLegalPage({
  program,
  locale,
  docKey,
}: {
  program: PublicLoyaltyProgram;
  locale: 'tr' | 'en';
  docKey: 'sadakat-uyelik-kosullari' | 'sadakat-aydinlatma';
}) {
  const portal = readLoyaltyPortal(program.portal);
  const r = program.restaurant;
  const doc = await loadLoyaltyLegal(docKey, locale, {
    name: r.name,
    address: [r.address, r.city].filter(Boolean).join(', ') || null,
    phone: r.phone,
    portal,
  });
  const { blocks } = renderLegalContentWithToc(doc.content, locale);
  const tr = locale === 'tr';
  // The legal text stays on a light page for readability, whatever the theme.
  const theme = portal.theme === 'dark' ? 'brand' : portal.theme;
  return (
    <div style={portalStyle({ theme }, program.accentColor)}>
      <CustomerPage
        start={
          <a href={`/l/${program.slug}${tr ? '' : '?lang=en'}`} className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-full">
            <ChevronLeft size={20} className="shrink-0" aria-hidden="true" />
            <BusinessRow name={r.name} logoUrl={portal.logoUrl} accentColor={program.accentColor} />
          </a>
        }
      >
        <h1 className="cp-title mt-3 px-1">{doc.title}</h1>
        {doc.description && <p className="cp-quiet mt-3 px-1">{doc.description}</p>}
        <article className="cp-card prose-legal mt-6 [overflow-wrap:anywhere]">{blocks}</article>
        <p className="cp-quiet mt-5 px-1 !text-[14px]">
          {tr ? 'Bu metin Buaze altyapısında, işletmenin bilgileriyle hazırlanmıştır.' : 'Prepared on Buaze with the business’s details.'}
        </p>
      </CustomerPage>
    </div>
  );
}
