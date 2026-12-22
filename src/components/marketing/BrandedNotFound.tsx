import Image from 'next/image';
import NotFoundContent from '@/components/marketing/NotFoundContent';

/**
 * Branded 404: what to do next on the left, an empty card stand on the
 * right. Used by app/global-not-found.tsx (unmatched URLs) and the
 * not-found.tsx files of the root segments whose pages call notFound()
 * ([locale], r, embed).
 *
 * Must stay free of dynamic APIs (headers/cookies/searchParams): not-found
 * boundaries are rendered into every route's tree, so one `headers()` call
 * here turns the whole site into per-request rendering (§35.12.3). The
 * locale comes from the URL on the client (NotFoundContent).
 */
export default function BrandedNotFound({
  detectLocaleOnClient = false,
}: {
  /** Set by app/global-not-found.tsx (see NotFoundContent). */
  detectLocaleOnClient?: boolean;
}) {
  return (
    <div className="grid min-h-dvh bg-white font-sans text-[#0A0A0A] lg:grid-cols-2">
      <NotFoundContent detectOnClient={detectLocaleOnClient} />
      <div className="p-3 pt-0 lg:p-4">
        <div className="relative aspect-[4/3] h-full w-full overflow-hidden rounded-[28px] bg-[#F5F5F3] lg:aspect-auto lg:rounded-[36px]">
          <Image src="/images/site/bos-stand.jpg" alt="" fill sizes="(max-width: 1023px) 100vw, 50vw" className="object-cover" />
        </div>
      </div>
    </div>
  );
}
