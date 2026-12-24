import { SettingsSkeleton } from '@/components/dashboard/settings/SettingsSkeleton';

/** İşletme ayarları: the list of sections on phones, general details from md up. */
export default function Loading() {
  return <SettingsSkeleton sections={6} fields={3} crumbs />;
}
