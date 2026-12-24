import type { Metadata } from 'next';
import AuthFrame from '../_components/AuthFrame';
import ForgotForm from '../_components/ForgotForm';
import { staffCopy } from '../_lib/copy';
import { readStaffLocale } from '../_lib/staff';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = staffCopy(await readStaffLocale());
  return { title: { absolute: t.title(t.forgot.title) } };
}

export default async function StaffForgotPage() {
  const locale = await readStaffLocale();
  const t = staffCopy(locale);
  return (
    <AuthFrame t={t} locale={locale} title={t.forgot.title} lead={t.forgot.lead} foot={<p className="sp-quiet">{t.forgot.none}</p>}>
      <ForgotForm locale={locale} />
    </AuthFrame>
  );
}
