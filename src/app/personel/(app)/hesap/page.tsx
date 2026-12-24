import type { Metadata } from 'next';
import { listStaffPhones } from '@/lib/staff-account';
import { formatStampInTimeZone } from '@/lib/timezone';
import AccountView from '../../_components/AccountView';
import { staffCopy } from '../../_lib/copy';
import { readStaffLocale, readStaffPhone, requireStaff } from '../../_lib/staff';

export async function generateMetadata(): Promise<Metadata> {
  const [me, locale] = await Promise.all([requireStaff(), readStaffLocale()]);
  const t = staffCopy(locale);
  return { title: { absolute: t.title(t.account, me.restaurant.name) } };
}

export default async function StaffAccountPage({ searchParams }: { searchParams: Promise<{ sifre?: string | string[] }> }) {
  const [me, locale, { sessions }, query] = await Promise.all([requireStaff(), readStaffLocale(), readStaffPhone(), searchParams]);
  const phones = await listStaffPhones(me.staffId);
  return (
    <AccountView
      locale={locale}
      person={{ name: me.name, title: me.title, code: me.code, email: me.email, phone: me.phone, password: !me.hasPassword ? 'none' : me.passwordGiven ? 'given' : 'own' }}
      business={{ name: me.restaurant.name, slug: me.restaurant.slug }}
      workplaces={sessions.length}
      phones={phones.map((phone) => ({ id: phone.id, label: phone.label, here: phone.id === me.deviceId, seen: formatStampInTimeZone(phone.lastSeenAt, locale) }))}
      openPassword={query.sifre === '1'}
    />
  );
}
