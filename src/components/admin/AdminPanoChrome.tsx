'use client';

import { usePathname } from 'next/navigation';
import nextDynamic from 'next/dynamic';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { LogOut, User } from 'lucide-react';
import Link from '@/components/navigation/IntentLink';
import BuazeLogo from '@/components/marketing/BuazeLogo';
import { SearchTrigger } from '@/components/panel/search/SearchTrigger';
import { PanelTopNav } from '@/components/panel/pano/PanelTopNav';
import type { PanoNavLink } from '@/components/panel/pano/nav-types';
import { PanelMobileNav } from '@/components/panel/pano/PanelMobileNav';
import { lowRatingBadge, useLowRatingCount } from '@/components/notifications/useLowRatingCount';
import { PanelRail, type RailSection } from '@/components/panel/pano/PanelRail';
import { ShownWith } from '@/components/panel/pano/panel-menu';
import type { ReactNode } from 'react';
import type { DashboardAnnouncement } from '@/components/dashboard/AnnouncementBanner';
import type { AdminPanelProfile } from '@/lib/admin-profile';
import { useAdminTranslation } from './AdminTranslationProvider';
import { adminRoleLabel, getActiveAdminHref, getAdminNav, toAdminNavRole, type AdminNavLeaf } from './admin-nav';
import { initialOf } from '@/lib/initial';

const NotificationBell = nextDynamic(() => import('@/components/notifications/NotificationBell'), {
  ssr: false,
  loading: () => <span aria-hidden className="inline-flex h-10 w-10 shrink-0" />,
});
const AdminCommandPalette = nextDynamic(() => import('@/components/admin/AdminCommandPalette'), {
  ssr: false,
  loading: () => null,
});

/** Opened every day: first in the menu, not inside the "Operasyon" group. */
const DAILY = new Set(['/admin/reviews', '/admin/restaurants']);
const PROFILE_HREF = '/admin/profile';

interface AdminPanoChromeProps {
  announcements?: DashboardAnnouncement[];
  profile: AdminPanelProfile | null;
  role: string;
  permissions: string[];
  /** The page column (scroll container + main) that sits right of the rail. */
  children: ReactNode;
}

/**
 * Admin panel chrome in the Pano design (docs/design/DASHBOARD_DESIGN.md §5.1),
 * the same shell as the owner panel: one menu with the daily pages, the page
 * groups, search and the bell; a top row only while the menu is folded; the
 * dock and its menu sheet below 1024px. Navigation comes from `admin-nav.ts`
 * (role + staff grants already applied); profile and sign-out open from the
 * card at the foot.
 */
export default function AdminPanoChrome({ announcements = [], profile, role, permissions, children }: AdminPanoChromeProps) {
  const pathname = usePathname();
  const { t, locale } = useAdminTranslation();
  const navLocale = locale === 'en' ? 'en' : 'tr';
  const isEn = navLocale === 'en';
  const navRole = toAdminNavRole(role);
  const lowRatings = useLowRatingCount('/admin');
  const tree = getAdminNav(navRole, new Set(permissions));
  const activeHref = getActiveAdminHref(
    pathname,
    tree.flatMap((entry) => (entry.type === 'item' ? [entry.href] : entry.children.map((child) => child.href))),
  );

  const toLink = (leaf: AdminNavLeaf): PanoNavLink => ({
    href: leaf.href,
    label: leaf.label[navLocale],
    icon: leaf.icon,
    active: leaf.href === activeHref,
    ...(leaf.href === '/admin/reviews' ? lowRatingBadge(lowRatings, navLocale) : {}),
  });
  const daily: PanoNavLink[] = [];
  // Every page group with its pages visible (folded, each group is one button
  // that opens its pages).
  const groups: RailSection[] = [];
  for (const entry of tree) {
    if (entry.type === 'item') {
      if (entry.href !== PROFILE_HREF) daily.push(toLink(entry));
      continue;
    }
    daily.push(...entry.children.filter((leaf) => DAILY.has(leaf.href)).map(toLink));
    const items = entry.children.filter((leaf) => !DAILY.has(leaf.href)).map(toLink);
    if (items.length > 0) groups.push({ id: entry.id, label: entry.label[navLocale], icon: entry.icon, collapse: 'menu', items });
  }

  const displayName =
    profile?.name || profile?.username || profile?.email?.split('@')[0] || (isEn ? 'User' : 'Kullanıcı');
  const initial = initialOf(displayName, '·');
  const roleLabel = adminRoleLabel(navRole, navLocale);

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout error', error);
    }
    window.location.href = '/admin';
  };
  const openSearch = () => window.dispatchEvent(new CustomEvent('buaze:admin-search-open'));

  const profileLabel = isEn ? 'Profile' : 'Profilim';
  const railBrand = (
    <Link href="/admin/dashboard" className="pn-brand" aria-label="Buaze" title="Buaze">
      <BuazeLogo size={40} variant="default" imageUrl={profile?.logoUrl} className="shrink-0" />
      <span className="pn-brand-word pn-side-label">buaze</span>
    </Link>
  );
  const brand = (
    <Link href="/admin/dashboard" className="pn-brand" aria-label="Buaze">
      <BuazeLogo size={34} variant="default" imageUrl={profile?.logoUrl} className="shrink-0" />
      <span className="pn-brand-word">buaze</span>
    </Link>
  );
  const bell = (align: 'start' | 'end') => (
    <NotificationBell locale={navLocale} announcements={announcements} panelBase="/admin" notificationsSettingsHref={null} align={align} />
  );
  const accountMenu = (
    <>
      {profile?.email && <p className="truncate px-3.5 pb-1.5 pt-2.5 text-[13px] text-pn-muted">{profile.email}</p>}
      <DropdownMenu.Item asChild>
        <Link href={PROFILE_HREF} className="bz-menu-item">
          <User size={17} aria-hidden="true" />
          <span className="flex-1">{profileLabel}</span>
        </Link>
      </DropdownMenu.Item>
      <DropdownMenu.Separator className="bz-menu-divider" />
      <DropdownMenu.Item className="bz-menu-item danger" onSelect={() => void handleLogout()}>
        <LogOut size={17} aria-hidden="true" />
        <span className="flex-1">{t('logout')}</span>
      </DropdownMenu.Item>
    </>
  );

  return (
    <>
      <AdminCommandPalette role={role} permissions={permissions} />
      <div className="flex min-h-0 flex-1">
      <PanelRail
        brand={railBrand}
        brandAction={
          <ShownWith menu="open" fallback={<span aria-hidden className="inline-flex h-10 w-10" />}>
            {bell('start')}
          </ShownWith>
        }
        search={<SearchTrigger locale={navLocale} variant="menu" onOpen={openSearch} />}
        sections={[{ id: 'daily', items: daily }, ...groups]}
        ariaLabel={isEn ? 'Side menu' : 'Yan menü'}
        user={{ name: displayName, sub: roleLabel, initial, label: profileLabel, menu: accountMenu }}
        labels={{ fold: isEn ? 'Collapse menu' : 'Menüyü daralt', unfold: isEn ? 'Expand menu' : 'Menüyü genişlet' }}
      />
      <div className="flex min-w-0 flex-1 flex-col lg:min-h-0">
      <PanelTopNav
        tabs={daily}
        ariaLabel={isEn ? 'Admin menu' : 'Yönetim menüsü'}
        actions={
          <>
            <SearchTrigger locale={navLocale} variant="pill-xl" onOpen={openSearch} />
            <ShownWith menu="folded" fallback={<span aria-hidden className="inline-flex h-[46px] w-[46px] shrink-0" />}>
              {bell('end')}
            </ShownWith>
          </>
        }
      />
      <PanelMobileNav
        brand={brand}
        tabs={daily}
        sections={groups}
        labels={{
          open: isEn ? 'Open menu' : 'Menüyü aç',
          close: isEn ? 'Close menu' : 'Menüyü kapat',
          dialog: isEn ? 'Admin menu' : 'Yönetim menüsü',
          menu: isEn ? 'Menu' : 'Menü',
          closeShort: isEn ? 'Close' : 'Kapat',
          dock: isEn ? 'Daily pages' : 'Günlük sayfalar',
        }}
        actions={
          <>
            <SearchTrigger locale={navLocale} variant="icon" onOpen={openSearch} />
            <ShownWith menu="phone" fallback={<span aria-hidden className="inline-flex h-11 w-11 shrink-0" />}>
              {bell('end')}
            </ShownWith>
          </>
        }
        menuFoot={
          <>
            <Link href={PROFILE_HREF} aria-current={pathname === PROFILE_HREF ? 'page' : undefined} className="pn-menu-user">
              <span className="pn-avatar-btn !h-10 !w-10" aria-hidden="true">{initial}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium leading-[1.3] text-pn-ink">{displayName}</span>
                <span className="block truncate text-[13px] leading-[1.35] text-pn-muted">{roleLabel}</span>
              </span>
              <span className="shrink-0 text-[13px] text-pn-muted">{profileLabel}</span>
            </Link>
            <button type="button" onClick={() => void handleLogout()} className="pn-menu-link" data-tone="danger">
              {t('logout')}
            </button>
          </>
        }
      />
      {children}
      </div>
      </div>
    </>
  );
}
