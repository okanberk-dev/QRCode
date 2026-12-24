/**
 * "En çok bahsedilenler": the topics customers write about (AI topic list, or
 * word counts on the admin page), most mentioned first. Each row says in
 * words whether the topic comes up in good or bad reviews and how often; the
 * bar carries the count. Presentational, server-friendly.
 */
export interface ThemeMention {
  theme: string;
  count: number;
  /** Share of mentions in positive reviews; unknown counts as mixed. */
  sentimentPositivePct?: number;
  sentimentNeutralPct?: number;
  sentimentNegativePct?: number;
}

export interface TopMentionsPolarityProps {
  themes: ThemeMention[];
  isTr?: boolean;
  limit?: number;
  /** `few`: too few comments; `working`: the list is being prepared. */
  state?: 'ready' | 'few' | 'working';
  /** For the `few` message. */
  commentCount?: number;
  minComments?: number;
}

type Polarity = 'positive' | 'negative' | 'neutral';

/** ≥ 60% positive → positive, < 35% → negative, else (or unknown) neutral. */
export function derivePolarity(pos: number | undefined): Polarity {
  if (typeof pos !== 'number') return 'neutral';
  if (pos >= 60) return 'positive';
  if (pos < 35) return 'negative';
  return 'neutral';
}

const MOOD: Record<Polarity, { tr: string; en: string; text: string; bar: string }> = {
  positive: { tr: 'çoğunlukla olumlu', en: 'mostly positive', text: 'text-pn-positive', bar: 'var(--color-pn-ink)' },
  neutral: { tr: 'karışık', en: 'mixed', text: 'text-pn-muted', bar: '#A3A3A3' },
  negative: { tr: 'çoğunlukla olumsuz', en: 'mostly negative', text: 'text-pn-negative', bar: 'var(--color-pn-negative)' },
};

export function TopMentionsPolarity({
  themes,
  isTr = true,
  limit = 5,
  state = 'ready',
  commentCount = 0,
  minComments = 4,
}: TopMentionsPolarityProps) {
  const items = themes.slice(0, limit);
  const max = Math.max(1, ...items.map((t) => t.count));

  return (
    <section className="bz-card flex h-full min-w-0 flex-col p-5 sm:p-6" aria-labelledby="top-mentions">
      <header className="pn-card-head">
        <h2 id="top-mentions" className="pn-card-title text-pn-ink">
          {isTr ? 'En çok bahsedilenler' : 'Most mentioned'}
        </h2>
      </header>
      {items.length > 0 ? (
        <ul className="flex flex-1 flex-col gap-3.5">
          {items.map((t) => {
            const mood = MOOD[derivePolarity(t.sentimentPositivePct)];
            return (
              <li key={t.theme}>
                <span className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="min-w-0 truncate font-medium text-pn-ink">{t.theme}</span>
                  <span className="shrink-0 text-pn-muted">
                    <span className={mood.text}>{isTr ? mood.tr : mood.en}</span>,{' '}
                    <span className="font-medium text-pn-ink">{t.count.toLocaleString(isTr ? 'tr-TR' : 'en-US')}</span>{' '}
                    {isTr ? 'kez' : t.count === 1 ? 'time' : 'times'}
                  </span>
                </span>
                <span className="pn-share mt-2" aria-hidden="true">
                  <span style={{ width: `${(t.count / max) * 100}%`, background: mood.bar }} />
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[14px] leading-[1.55] text-pn-muted">
          {state === 'few'
            ? isTr
              ? `Konuları çıkarmak için en az ${minComments} yazılı yorum gerekir; bu dönemde ${commentCount} var.`
              : `Topics need at least ${minComments} written comments; this period has ${commentCount}.`
            : state === 'working'
              ? isTr
                ? 'Yorumlardaki konular çıkarılıyor. Birkaç dakika sonra burada olur.'
                : 'The topics in your comments are being worked out. They will be here in a few minutes.'
              : isTr
                ? 'Bu dönemin yorumlarında öne çıkan bir konu yok.'
                : 'No topic stands out in this period.'}
        </p>
      )}
    </section>
  );
}

export default TopMentionsPolarity;
