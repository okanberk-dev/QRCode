/** Who runs the card, and its two legal texts. */
export default function PortalFooter({
  locale,
  slug,
  businessName,
  preview = false,
}: {
  locale: 'tr' | 'en';
  slug: string;
  businessName: string;
  preview?: boolean;
}) {
  const tr = locale === 'tr';
  const legal = (page: string) => (preview ? undefined : `/l/${slug}/${page}${tr ? '' : '?lang=en'}`);
  return (
    <footer className="text-center text-[14px] text-[color:var(--cp-muted)]">
      <p className="text-balance">
        {tr ? `Bu kartı ${businessName} veriyor. Buaze ile çalışır.` : `This card is from ${businessName}. It works with Buaze.`}
      </p>
      <p className="flex flex-wrap justify-center gap-x-5">
        <a href={legal('kosullar')} className="cp-link">
          {tr ? 'Üyelik koşulları' : 'Membership terms'}
        </a>
        <a href={legal('aydinlatma')} className="cp-link">
          {tr ? 'Aydınlatma metni' : 'Privacy notice'}
        </a>
      </p>
    </footer>
  );
}
