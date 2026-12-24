import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loadDoor } from '@/app/mesai/_lib/door';
import AuthFrame from '../_components/AuthFrame';
import LoginForm from '../_components/LoginForm';
import { staffCopy } from '../_lib/copy';
import { readStaffLocale, readStaffPhone } from '../_lib/staff';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = staffCopy(await readStaffLocale());
  return { title: { absolute: t.title(t.login.submit) } };
}

/** `?i=<slug>`: the business is known, so the staff number is enough to say who one is. `?ekle=1`: one more workplace. */
export default async function StaffLoginPage({ searchParams }: { searchParams: Promise<Partial<Record<'i' | 'ekle', string | string[]>>> }) {
  const [query, locale, { active }] = await Promise.all([searchParams, readStaffLocale(), readStaffPhone()]);
  const adding = query.ekle === '1';
  if (active && !adding) redirect('/personel');
  const t = staffCopy(locale);
  const door = typeof query.i === 'string' ? await loadDoor(query.i) : null;
  return (
    <AuthFrame
      t={t}
      locale={locale}
      title={t.login.title}
      lead={door ? t.login.leadAt(door.business.name) : t.login.lead}
      foot={
        <>
          <h2 className="text-[16px]">{t.login.help}</h2>
          <p className="sp-quiet mt-1">{t.login.helpLead}</p>
          <p className="sp-quiet mt-3">
            {t.login.owner}{' '}
            <a className="ms-link !text-[15px]" href={`/${locale}/auth/login`}>
              {t.login.ownerLink}
            </a>
          </p>
        </>
      }
    >
      <LoginForm locale={locale} slug={door?.business.slug ?? null} />
      {active && adding && (
        <Link href="/personel" className="ms-link mt-3">
          {t.login.stay}
        </Link>
      )}
    </AuthFrame>
  );
}
