import { toSentenceCase } from '@/components/panel/pano/sentence-case';

// AI insights (owner + admin analytics): the card title and up to three plain
// rows, a short name and one sentence each. No colour, no icons: it is a note
// next to the numbers, not a number.
//
// Server-friendly (data prop). When all three fields are empty the card is
// hidden (extractStructuredInsight fail → fallback empty → nothing renders).

export interface AiInsightsCardProps {
  trend: string;
  win: string;
  risk: string;
  isTr?: boolean;
  /** Header title override; default "AI içgörüleri" + "Bu hafta" subtitle. */
  eyebrowLabel?: string;
  /** Number of reviews the insight was built from — shown as a grey footer. */
  sourceCount?: number;
}

export function AiInsightsCard({
  trend,
  win,
  risk,
  isTr = true,
  eyebrowLabel,
  sourceCount,
}: AiInsightsCardProps) {
  const rows = [
    {
      key: 'trend',
      label: isTr ? 'Eğilim' : 'Trend',
      body: trend,
    },
    {
      key: 'win',
      label: isTr ? 'Güçlü yön' : 'Strength',
      body: win,
    },
    {
      key: 'risk',
      label: isTr ? 'Dikkat' : 'Watch',
      body: risk,
    },
  ].filter((r) => r.body.trim().length > 0);
  if (rows.length === 0) return null;

  const title = eyebrowLabel
    ? toSentenceCase(eyebrowLabel, isTr ? 'tr' : 'en')
    : isTr
      ? 'AI içgörüleri'
      : 'AI insights';
  const subtitle = eyebrowLabel ? null : isTr ? 'Bu hafta' : 'This week';

  return (
    <section className="bz-card p-5 sm:p-6" aria-label={eyebrowLabel ? title : `${title}, ${subtitle}`}>
      <header className="pn-card-head">
        <h2 className="pn-card-title text-pn-ink">{title}</h2>
        {subtitle && <span className="shrink-0 text-[14px] text-pn-muted">{subtitle}</span>}
      </header>
      <dl className="pn-list">
        {rows.map((r) => (
          <div key={r.key} className="py-3 first:pt-0 last:pb-0">
            <dt className="text-[15px] font-medium text-pn-ink">{r.label}</dt>
            <dd className="mt-0.5 text-[14px] leading-[1.55] text-pn-muted">{r.body}</dd>
          </div>
        ))}
      </dl>

      {typeof sourceCount === 'number' && sourceCount > 0 && (
        <p className="mt-3 text-[13px] text-pn-muted">
          {isTr ? `Kaynak: son ${sourceCount} yorum` : `Source: last ${sourceCount} reviews`}
        </p>
      )}
    </section>
  );
}

export default AiInsightsCard;
