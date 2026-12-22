import type { Metadata, Viewport } from 'next';
import './mesai.css';
import RootHtml from '@/components/root/RootHtml';
import { buildBaseMetadata, ROOT_VIEWPORT } from '@/lib/root-metadata';

// Root layout of the staff pages (/mesai/<slug>, CLAUDE.md §52, §68). The
// pages set <html lang> to "en" on the client for English readers.
// `secure`: no analytics, no cookie banner, no third-party script — the
// address carries the door code and the page shows a person's hours.
export const viewport: Viewport = { ...ROOT_VIEWPORT, themeColor: '#F6F6F6' };

export async function generateMetadata(): Promise<Metadata> {
  const base = await buildBaseMetadata();
  return { ...base, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default function StaffRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <RootHtml lang="tr" secure>
      {children}
    </RootHtml>
  );
}
