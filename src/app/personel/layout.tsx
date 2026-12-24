import type { Metadata, Viewport } from 'next';
import '../mesai/mesai.css';
import './personel.css';
import RootHtml from '@/components/root/RootHtml';
import { buildBaseMetadata, ROOT_VIEWPORT } from '@/lib/root-metadata';
import { staffCopy } from './_lib/copy';
import { readStaffLocale } from './_lib/staff';

// Root layout of the staff panel (CLAUDE.md §52, §69). `secure`: no
// analytics, no cookie banner, no third-party script — the pages show a
// person's hours and an invitation carries its secret in the address.
export const viewport: Viewport = { ...ROOT_VIEWPORT, themeColor: '#F6F6F6' };

export async function generateMetadata(): Promise<Metadata> {
  const [base, locale] = await Promise.all([buildBaseMetadata(), readStaffLocale()]);
  const t = staffCopy(locale);
  return {
    ...base,
    title: { absolute: t.appName },
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
    manifest: `/staff-${locale}.webmanifest`,
    icons: { icon: base.icons && typeof base.icons === 'object' && 'icon' in base.icons ? base.icons.icon : undefined, apple: [{ url: '/staff-apple-icon.png', sizes: '180x180', type: 'image/png' }] },
    appleWebApp: { capable: true, statusBarStyle: 'default', title: t.appName },
  };
}

export default async function StaffPanelRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <RootHtml lang={await readStaffLocale()} secure>
      {children}
    </RootHtml>
  );
}
