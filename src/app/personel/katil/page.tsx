import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { openStaffLink } from '@/lib/staff-account';
import { firstNameOf } from '@/lib/staff-words';
import AuthFrame from '../_components/AuthFrame';
import JoinForm from '../_components/JoinForm';
import { staffCopy } from '../_lib/copy';
import { readStaffLocale, readStaffPhone } from '../_lib/staff';

export const dynamic = 'force-dynamic';

/** Chat programs show the title of a link: no name of anybody. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: { absolute: staffCopy(await readStaffLocale()).join.metaTitle } };
}

/** An invitation or a reset link. Opening it changes nothing; the button does. */
export default async function StaffJoinPage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const [query, locale, { sessions }] = await Promise.all([searchParams, readStaffLocale(), readStaffPhone()]);
  const t = staffCopy(locale);
  const token = typeof query.t === 'string' ? query.t : '';
  const link = await openStaffLink(token);
  // People open the message again instead of a bookmark: on their own phone it simply leads to the panel.
  const staffId = link.state === 'ok' ? link.person.id : link.state === 'bad' ? null : link.staffId;
  const isReset = link.state === 'ok' && link.person.kind === 'reset';
  if (!isReset && sessions.some((session) => session.staffId === staffId)) redirect('/personel');

  if (link.state !== 'ok') {
    const [title, lead] =
      link.state === 'bad'
        ? [t.join.badTitle, t.join.badLead]
        : link.state === 'used'
          ? [t.join.usedTitle, t.join.usedLead]
          : [t.join.expiredTitle, link.kind === 'reset' ? t.join.expiredReset : t.join.expiredLead];
    const again = link.state === 'expired' && link.kind === 'reset';
    return (
      <AuthFrame t={t} locale={locale} title={title} lead={lead}>
        <Link href={again ? '/personel/sifre' : link.state === 'bad' ? '/personel/giris' : `/personel/giris?i=${link.slug}`} className="ms-button !min-h-[60px] !text-[18px]" data-kind="plain">
          {again ? t.join.toForgot : t.join.toLogin}
        </Link>
      </AuthFrame>
    );
  }

  const { person } = link;
  const first = firstNameOf(person.name);
  return (
    <AuthFrame
      t={t}
      locale={locale}
      title={isReset ? t.join.resetTitle : t.join.hello(first)}
      lead={isReset ? t.join.resetLead(person.restaurant.name) : t.join.lead(person.restaurant.name)}
      foot={
        <>
          {!isReset && <p className="sp-quiet">{t.join.notYou(first)}</p>}
          <a className="ms-link" href={`/mesai/${person.restaurant.slug}/aydinlatma${locale === 'en' ? '?lang=en' : ''}`}>
            {t.join.notice}
          </a>
        </>
      }
    >
      <JoinForm locale={locale} token={token} reset={isReset} />
    </AuthFrame>
  );
}
