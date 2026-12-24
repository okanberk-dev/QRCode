import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isDayKey } from '@/lib/attendance';
import { loadStaffHours } from '@/lib/staff-panel-data';
import HoursList from '../../_components/HoursList';
import Seen from '../../_components/Seen';
import { staffCopy } from '../../_lib/copy';
import { readStaffLocale, requireStaff } from '../../_lib/staff';

export async function generateMetadata(): Promise<Metadata> {
  const [me, locale] = await Promise.all([requireStaff(), readStaffLocale()]);
  const t = staffCopy(locale);
  return { title: { absolute: t.title(t.tabs.hours, me.restaurant.name) } };
}

const one = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

/** `gun` opens a day (and its month), `duzelt=1` with the form for another time. */
export default async function StaffHoursPage({ searchParams }: { searchParams: Promise<Partial<Record<'ay' | 'gun' | 'duzelt', string | string[]>>> }) {
  const [me, locale, query] = await Promise.all([requireStaff(), readStaffLocale(), searchParams]);
  const day = one(query.gun);
  const month = one(query.ay);
  const wanted = isDayKey(day) ? day : isDayKey(month) ? month : null;
  const data = await loadStaffHours(me, locale, wanted);
  if (!data) notFound();
  return (
    <>
      <Seen answers />
      <HoursList
        key={data.range.from}
        locale={locale}
        view={data.view}
        month={new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${data.range.from}T00:00:00Z`))}
        current={data.range.to >= data.today}
        earlier={data.earlier}
        later={data.later}
        openDay={isDayKey(day) ? day : null}
        correct={one(query.duzelt) === '1'}
      />
    </>
  );
}
