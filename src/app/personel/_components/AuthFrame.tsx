import type { ReactNode } from 'react';
import BuazeLogo from '@/components/marketing/BuazeLogo';
import type { StaffCopy } from '../_lib/copy';
import LanguageSwitch from './LanguageSwitch';

/** Sign in, an invitation, a new password: one narrow column, one job. */
export default function AuthFrame({ t, locale, title, lead, children, foot }: { t: StaffCopy; locale: 'tr' | 'en'; title: string; lead?: ReactNode; children?: ReactNode; foot?: ReactNode }) {
  return (
    <div className="ms-page sp-page">
      <header className="mx-auto flex w-full max-w-[460px] items-center justify-between px-5 pt-[calc(12px+env(safe-area-inset-top,0px))]">
        <span className="inline-flex min-h-[44px] items-center gap-2 text-[15px] font-semibold">
          <BuazeLogo size={24} />
          {t.appName}
        </span>
        <LanguageSwitch locale={locale} label={t.otherLanguage} />
      </header>
      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-5 pb-8 pt-[8dvh]">
        <h1 className="sp-title">{title}</h1>
        {lead && <div className="sp-quiet mt-3 !text-[17px]">{lead}</div>}
        {children && <div className="mt-7">{children}</div>}
        {foot && <div className="mt-auto pt-10">{foot}</div>}
      </main>
    </div>
  );
}
