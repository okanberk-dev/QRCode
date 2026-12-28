// Client-safe, pure (no React, no Prisma): tests/module-account-state.test.ts.
import type { ModuleOverview } from '@/lib/module-overview';
import { UNASSIGNED_PLAN } from '@/lib/account-status';

/** Where the owner goes when there is no plan to choose on the page. */
export type AccountAction = 'billing' | 'meeting' | 'write';

export interface AccountState {
  title: string;
  body: string;
  /** Next to the plans only the way to billing; the rest when the page shows none (no basket). */
  action: AccountAction | null;
}

type Copy = { tr: string; en: string };

function trialTitle(days: number | null): Copy {
  if (days == null) return { tr: 'Deneme sürenizdesiniz', en: 'You are on the free trial' };
  if (days <= 0) return { tr: 'Deneme süreniz bugün bitiyor', en: 'Your trial ends today' };
  return {
    tr: `Deneme sürenizin bitmesine ${days} gün var`,
    en: `${days} ${days === 1 ? 'day' : 'days'} left in your trial`,
  };
}

/**
 * The first lines of the Modüller page: what the account has right now and
 * what follows (CLAUDE.md §15.2). One answer per kind of account; team members
 * and viewers read the same facts without anything to pay.
 */
export function accountState(data: ModuleOverview, locale: 'tr' | 'en'): AccountState {
  const pick = (title: Copy, body: Copy, action: AccountAction | null = null): AccountState => ({
    title: title[locale],
    body: body[locale],
    action: data.basket && action !== 'billing' ? null : action,
  });
  const plan = data.planName ?? '';
  const yourPlan: Copy = { tr: `Paketiniz: ${plan}`, en: `Your plan: ${plan}` };
  // Every module but Google replies, unless one was switched off by hand.
  const allOn = data.rows.every((r) => r.key === 'googleReviews' || r.status !== 'switched_off');
  const openNow: Copy = allOn
    ? { tr: 'Google yanıtları dışında bütün modüller şu an açık.', en: 'Every module except Google replies is on right now.' }
    : { tr: '', en: '' };
  const say = (...parts: Copy[]): Copy => ({
    tr: parts.map((p) => p.tr).filter(Boolean).join(' '),
    en: parts.map((p) => p.en).filter(Boolean).join(' '),
  });

  if (data.role !== 'owner') {
    const owner: Copy = {
      tr: 'Paketi ve ödemeyi işletme sahibi yönetir.',
      en: 'The business owner manages the plan and payments.',
    };
    if (data.isTrial) return pick(trialTitle(data.trialDaysLeft), say(openNow, owner));
    if (data.account === 'unassigned') return pick(UNASSIGNED_PLAN, owner);
    return pick(plan ? yourPlan : { tr: 'Paket yok', en: 'No plan' }, owner);
  }

  if (data.needsMeeting) {
    return pick(
      data.isTrial ? trialTitle(data.trialDaysLeft) : { tr: 'Paketinizi birlikte belirleyelim', en: 'Let us set up your plan together' },
      {
        tr: 'İşletme sayınız kartla ödenen paketlerin üstünde. Franchise fiyatını şube sayınıza göre görüşmede belirleriz.',
        en: 'You have more businesses than the plans paid by card cover. We agree the Franchise price with you in a meeting, based on your branches.',
      },
      'meeting',
    );
  }

  switch (data.account) {
    case 'trial':
      return pick(
        trialTitle(data.trialDaysLeft),
        say(openNow, {
          tr: 'Deneme bitince seçtiğiniz paketteki modüller açık kalır. Paket seçmezseniz hesabınız ücretsiz kullanımla açık kalır.',
          en: 'When the trial ends, the modules in the plan you choose stay on. If you choose none, your account stays open on free use.',
        }),
        'write',
      );
    case 'free':
      return pick(
        { tr: 'Hesabınız ücretsiz kullanımda', en: 'Your account is on free use' },
        {
          tr: 'İşletmeleriniz, değerlendirme QR kodlarınız ve geri bildirim kutunuz açık. Aşağıdaki modüller bir paketle açılır.',
          en: 'Your businesses, rating QR codes and feedback inbox stay open. The modules below open with a plan.',
        },
        'write',
      );
    case 'card':
      if (data.isTrial) {
        return pick(
          yourPlan,
          {
            tr: `${trialTitle(data.trialDaysLeft).tr}. O güne kadar her şey açık kalır, sonra paketinizdeki modüller sürer.`,
            en: `${trialTitle(data.trialDaysLeft).en}. Everything stays on until then; after that the modules in your plan go on.`,
          },
          'billing',
        );
      }
      return pick(
        yourPlan,
        data.basket && !data.basket.currentPlanId
          ? {
              tr: 'Bu paket artık satılmıyor, ama sizde aynı fiyatla sürer. Süreyi Faturalama bölümünden uzatırsınız.',
              en: 'This plan is no longer sold, but yours goes on at the same price. You extend it under Billing.',
            }
          : {
              tr: 'Süreyi uzatmak ve faturalarınızı görmek için Faturalama bölümünü açın.',
              en: 'To extend the period or see your invoices, open Billing.',
            },
        'billing',
      );
    case 'past_due':
      return pick(
        yourPlan,
        {
          tr: 'Son ödemeniz alınamadı. Paketinizin sürmesi için ödemeyi Faturalama bölümünden tamamlayın.',
          en: 'Your last payment did not go through. Complete it under Billing to keep your plan.',
        },
        'billing',
      );
    case 'contract':
      return pick(
        yourPlan,
        {
          tr: 'Paketinizi ve ödemenizi ekibimiz düzenliyor. Değiştirmek isterseniz bize yazın.',
          en: 'Our team arranges your plan and payment. Write to us to change it.',
        },
        'write',
      );
    case 'unassigned':
      return pick(
        UNASSIGNED_PLAN,
        data.basket
          ? {
              tr: 'Açık olan modülleri ekibimiz açtı. Paket seçerseniz yalnız o paketteki modüller açık kalır; kapanacak olanlar her paketin altında yazar.',
              en: 'Our team turned your modules on. If you choose a plan, only the modules in it stay on; the ones that turn off are listed under each plan.',
            }
          : {
              tr: 'Açık olan modülleri ekibimiz açtı. Paket seçmek için bize yazın.',
              en: 'Our team turned your modules on. Write to us to choose a plan.',
            },
        'write',
      );
    case 'none':
      return pick(
        { tr: 'Etkin bir paketiniz yok', en: 'You have no active plan' },
        { tr: 'Paket seçince içindeki modüller bütün işletmelerinizde açılır.', en: 'The plan you choose turns its modules on for all your businesses.' },
        'write',
      );
  }
}
