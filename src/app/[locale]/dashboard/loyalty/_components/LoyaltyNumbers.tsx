'use client';

// How the card is doing, in one slim row under the till.
import { InfoTip, Sparkline } from '@/components/ui';
import type { StatsDto } from './loyalty-client';

export default function LoyaltyNumbers({ locale, stats }: { locale: 'tr' | 'en'; stats: StatsDto }) {
  const tr = locale === 'tr';
  const returning = stats.visitedMembers > 0 ? Math.round((stats.returningMembers / stats.visitedMembers) * 100) : null;
  const items = [
    {
      id: 'visits',
      label: tr ? 'Ziyaret' : 'Visits',
      value: stats.visits30,
      info: tr ? 'Son 30 günde kasada damga ya da puan eklenen ziyaretler.' : 'Visits in the last 30 days with stamps or points added at the counter.',
      after: stats.daily.length > 1 ? (
        <span className="max-sm:hidden">
          <Sparkline values={stats.daily.map((d) => d.visits)} w={64} h={24} fillOpacity={0} />
        </span>
      ) : null,
    },
    {
      id: 'rewards',
      label: tr ? 'Verilen ödül' : 'Rewards given',
      value: stats.rewards30,
      info: tr ? 'Son 30 günde kasada verilen ödüller.' : 'Rewards given at the counter in the last 30 days.',
    },
    {
      id: 'new',
      label: tr ? 'Yeni üye' : 'New members',
      value: stats.newMembers30,
      info: tr ? 'Son 30 günde kartını açan müşteriler.' : 'Customers who opened a card in the last 30 days.',
    },
    {
      id: 'returning',
      label: tr ? 'Tekrar gelen' : 'Came back',
      value: returning === null ? (tr ? 'Yok' : 'None') : tr ? `%${returning}` : `${returning}%`,
      info: tr ? 'En az bir kez gelen üyelerden yeniden gelenlerin oranı, tüm zamanlar.' : 'Members with a visit who came at least once more, all time.',
    },
  ];
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="loyalty-numbers">
      <h2 id="loyalty-numbers" className="text-[14px] font-medium text-pn-ink">
        {tr ? 'Son 30 gün' : 'Last 30 days'}
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
        {items.map((item) => (
          <div key={item.id} className="min-w-0">
            <dt className="flex items-center gap-1 text-[13px] text-pn-muted">
              {item.label}
              <InfoTip label={item.label} text={item.info} isTr={tr} />
            </dt>
            <dd className="mt-0.5 flex items-center gap-3">
              <span className="pn-num text-[26px] leading-[1.2] text-pn-ink">{item.value}</span>
              {item.after}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
