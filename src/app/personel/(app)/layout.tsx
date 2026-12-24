import { after } from 'next/server';
import { touchStaffSession } from '@/lib/staff-account';
import { countNewPlanDays } from '@/lib/staff-panel-data';
import { initialsOf } from '@/lib/staff-words';
import Dock from '../_components/Dock';
import Header from '../_components/Header';
import KeepFresh from '../_components/KeepFresh';
import { readStaffLocale, readStaffPhone, requireStaff } from '../_lib/staff';

export const dynamic = 'force-dynamic';

export default async function StaffAppLayout({ children }: { children: React.ReactNode }) {
  const [me, locale] = await Promise.all([requireStaff(), readStaffLocale()]);
  const [{ sessions }, newDays] = await Promise.all([readStaffPhone(), countNewPlanDays(me.staffId)]);
  after(() => touchStaffSession(me).catch(() => undefined));
  return (
    <div className="ms-page sp-page">
      <Header
        locale={locale}
        initials={initialsOf(me.name)}
        name={me.name}
        workplaces={sessions.map((session) => ({ slug: session.restaurant.slug, name: session.restaurant.name }))}
      />
      <main className="sp-main sp-wide">{children}</main>
      <Dock locale={locale} newDays={newDays > 0} />
      <KeepFresh />
    </div>
  );
}
