import { SettingsSkeleton } from '@/components/dashboard/settings/SettingsSkeleton';

/** Hesabım: the list of sections on phones, the Profile section from md up. */
export default function Loading() {
  return <SettingsSkeleton sections={8} fields={4} />;
}
