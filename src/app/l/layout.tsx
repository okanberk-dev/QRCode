import type { Metadata, Viewport } from 'next';
import '@/components/loyalty/loyalty-motion.css';
import '@/components/loyalty/customer/customer.css';
import RootHtml from '@/components/root/RootHtml';
import { buildBaseMetadata, ROOT_VIEWPORT } from '@/lib/root-metadata';

// Root layout for the loyalty join and card pages (/l/...). One root layout
// per top-level segment (CLAUDE.md §52); the pages switch <html lang> to
// "en" on the client when the customer reads them in English.
//
// `secure`: no analytics, no cookie banner, no third-party script (§61).
// A card URL carries the card's secret token; GA / Yandex would otherwise
// receive it with the page URL once a visitor accepts analytics cookies.
export const viewport: Viewport = ROOT_VIEWPORT;

export function generateMetadata(): Promise<Metadata> {
  return buildBaseMetadata();
}

export default function LoyaltyRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <RootHtml lang="tr" secure>
      {children}
    </RootHtml>
  );
}
