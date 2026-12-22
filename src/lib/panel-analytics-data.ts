import type { KpiSpec } from '@/components/dashboard/analytics/AnalyticsKpiGrid';
import type { ThemeMention } from '@/components/dashboard/analytics/TopMentionsPolarity';
import { calculateNPS, satisfactionDisplay } from '@/lib/analytics-nps';
import { buildBusyHours, type BusyHours } from '@/lib/busy-hours';
import { describeChange, describeRatingChange, metricInfo, metricLabel } from '@/lib/feedback-metrics';
import { platformOpens, starBreakdown } from '@/lib/home-overview';
import { analyticsPeriod } from '@/lib/period-window';
import { prisma } from '@/lib/prisma';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { buildVolumeSeries, type VolumePoint } from '@/lib/volume-series';

const STOPWORDS = new Set([
  'ama',
  'ancak',
  'bile',
  'bir',
  'çok',
  'daha',
  'değil',
  'gibi',
  'için',
  'ile',
  'olan',
  'olarak',
  'sonra',
  'the',
  'and',
  'that',
  'this',
  'with',
  'from',
  'have',
  'was',
  'were',
  'not',
  'very',
  'really',
]);

export interface PanelAnalyticsRestaurant {
  id: string;
  name: string;
  targetRating: number | null;
}

export interface PanelAnalyticsData {
  kpis: KpiSpec[];
  volumePoints: VolumePoint[];
  platforms: ReturnType<typeof platformOpens>;
  stars: ReturnType<typeof starBreakdown>;
  themes: ThemeMention[];
  busy: BusyHours;
  insight: { trend: string; win: string; risk: string };
  reviewsCount: number;
  windowDays: number;
}

function responseLabel(hours: number | null, isTr: boolean) {
  if (hours === null) return '—';
  if (hours < 1) return `${Math.round(hours * 60)} ${isTr ? 'dk' : 'm'}`;
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  return minutes > 0
    ? `${whole}${isTr ? 'sa' : 'h'} ${minutes}${isTr ? 'dk' : 'm'}`
    : `${whole}${isTr ? 'sa' : 'h'}`;
}

function trendSentence(
  reviewsCount: number,
  prevCount: number,
  windowDays: number,
  isTr: boolean,
): string {
  if (reviewsCount === 0) return '';
  const lead = isTr
    ? `${windowDays} günlük pencerede ${reviewsCount} yorum toplandı`
    : `${reviewsCount} reviews collected in the ${windowDays}-day window`;
  if (prevCount === 0) {
    return isTr
      ? `${lead}; önceki dönemde yorum yoktu.`
      : `${lead}; there were no reviews in the previous period.`;
  }
  const pct = Math.round(((reviewsCount - prevCount) / prevCount) * 1000) / 10;
  const abs = Math.abs(pct).toLocaleString(isTr ? 'tr-TR' : 'en-US');
  if (pct === 0) {
    return isTr ? `${lead}; önceki dönemle aynı seviyede.` : `${lead}; flat versus the previous period.`;
  }
  if (pct > 0) {
    return isTr
      ? `${lead}; önceki döneme göre %${abs} arttı.`
      : `${lead}; up ${abs}% versus the previous period.`;
  }
  return isTr
    ? `${lead}; önceki döneme göre %${abs} azaldı.`
    : `${lead}; down ${abs}% versus the previous period.`;
}

function tokenize(comment: string) {
  return comment
    .toLocaleLowerCase('tr-TR')
    .split(/[^a-z0-9ğüşöçıİĞÜŞÖÇ]+/i)
    .map((word) => word.trim())
    .filter((word) => word.length >= 4 && !STOPWORDS.has(word));
}

export async function buildPanelAnalyticsData({
  restaurants,
  rangeKey,
  platformFilter,
  locale,
}: {
  restaurants: PanelAnalyticsRestaurant[];
  rangeKey: string;
  platformFilter: string | null;
  locale: 'tr' | 'en';
}): Promise<PanelAnalyticsData> {
  const isTr = locale === 'tr';
  const restaurantIds = restaurants.map((restaurant) => restaurant.id);
  const now = Date.now();
  const timeZone = resolveDisplayTimeZone();
  const period = analyticsPeriod({ range: rangeKey }, new Date(now), timeZone);
  const windowDays = period.days;

  if (restaurantIds.length === 0) {
    return {
      kpis: [],
      volumePoints: buildVolumeSeries([], { windowDays, end: period.end, timeZone, locale }),
      platforms: platformOpens([]),
      stars: starBreakdown([]),
      themes: [],
      busy: buildBusyHours([], timeZone),
      insight: { trend: '', win: '', risk: '' },
      reviewsCount: 0,
      windowDays,
    };
  }

  const baseWhere = {
    restaurantId: { in: restaurantIds },
    ...(platformFilter ? { platform: platformFilter } : {}),
  } as const;

  const [feedbacksWindow, prevAggregate] = await prisma.$transaction([
    prisma.feedback.findMany({
      where: { ...baseWhere, createdAt: { gte: period.start, lte: period.end } },
      select: {
        id: true,
        restaurantId: true,
        rating: true,
        platform: true,
        comment: true,
        createdAt: true,
        redirected: true,
        tableNumber: true,
        replies: {
          select: { createdAt: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    }),
    prisma.feedback.aggregate({
      where: { ...baseWhere, createdAt: { gte: period.prevStart, lte: period.prevEnd } },
      _count: { _all: true },
      _avg: { rating: true },
    }),
  ]);
  const feedbacksPrevWindow = prevAggregate._count._all;

  const reviewsCount = feedbacksWindow.length;
  const avgRatingNow =
    reviewsCount > 0
      ? feedbacksWindow.reduce((sum, feedback) => sum + (feedback.rating ?? 0), 0) / reviewsCount
      : 0;

  const npsResult = calculateNPS(feedbacksWindow.map((feedback) => ({ rating: feedback.rating ?? 0 })));
  const repliedCount = feedbacksWindow.filter((feedback) => feedback.replies.length > 0).length;

  let totalResponseMs = 0;
  let responseCount = 0;
  for (const feedback of feedbacksWindow) {
    const firstReply = feedback.replies[0]?.createdAt;
    if (!firstReply) continue;
    const diff = firstReply.getTime() - feedback.createdAt.getTime();
    if (diff > 0) {
      totalResponseMs += diff;
      responseCount += 1;
    }
  }
  const avgResponseHours = responseCount > 0 ? totalResponseMs / responseCount / 3600000 : null;

  const targetRatings = restaurants
    .map((restaurant) => restaurant.targetRating)
    .filter((rating): rating is number => typeof rating === 'number');
  const resolvedTargetRating =
    targetRatings.length > 0
      ? Math.round((targetRatings.reduce((sum, rating) => sum + rating, 0) / targetRatings.length) * 10) / 10
      : 4.0;

  // Same card language as the owner analytics page (§58): sentence-case
  // labels, Turkish decimals, a trend only where it is the card's own series.
  const dec = (v: number, digits: number) => (isTr ? v.toFixed(digits).replace('.', ',') : v.toFixed(digits));
  const fmt = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const satisfaction = satisfactionDisplay(npsResult, isTr);
  const prevAverage = prevAggregate._avg.rating;
  const kpis: KpiSpec[] = [
    {
      label: metricLabel('ratings', isTr),
      info: metricInfo('ratings', isTr),
      value: fmt(reviewsCount),
      change: feedbacksPrevWindow > 0 ? describeChange(reviewsCount, feedbacksPrevWindow, { isTr }) : null,
      changeNote:
        feedbacksPrevWindow > 0
          ? isTr
            ? `önceki dönemde ${fmt(feedbacksPrevWindow)}`
            : `${fmt(feedbacksPrevWindow)} in the period before`
          : isTr
            ? 'Önceki dönemde puan yok'
            : 'No ratings in the period before',
    },
    {
      label: metricLabel('avgRating', isTr),
      info: metricInfo('avgRating', isTr),
      value: avgRatingNow > 0 ? dec(avgRatingNow, 2) : '—',
      change: describeRatingChange(avgRatingNow || null, prevAverage ?? null, isTr),
      changeNote: prevAverage
        ? isTr
          ? `önceki dönemde ${dec(prevAverage, 2)}`
          : `${dec(prevAverage, 2)} in the period before`
        : undefined,
      subtitle: isTr ? `İşletmelerin hedef ortalaması ${dec(resolvedTargetRating, 1)}` : `Average target ${dec(resolvedTargetRating, 1)}`,
    },
    {
      // "NPS" in plain words (2026-11-28, lib/analytics-nps.ts satisfactionDisplay).
      label: metricLabel('satisfaction', isTr),
      info: metricInfo('satisfaction', isTr),
      value: satisfaction?.value ?? '—',
      subtitle: satisfaction?.subtitle ?? (isTr ? 'Bu dönemde puan yok' : 'No ratings in this period'),
    },
    {
      label: isTr ? 'Yanıt süresi' : 'Reply time',
      value: responseLabel(avgResponseHours, isTr),
      subtitle:
        repliedCount > 0
          ? isTr
            ? `${fmt(repliedCount)} yanıtın ortalaması`
            : `Average of ${fmt(repliedCount)} replies`
          : isTr
            ? 'Bu dönemde yanıt yok'
            : 'No replies in this period',
    },
  ];

  const themeMap = new Map<string, { count: number; pos: number; neu: number; neg: number }>();
  for (const feedback of feedbacksWindow) {
    if (!feedback.comment) continue;
    for (const token of new Set(tokenize(feedback.comment))) {
      const current = themeMap.get(token) ?? { count: 0, pos: 0, neu: 0, neg: 0 };
      current.count += 1;
      if ((feedback.rating ?? 0) >= 4) current.pos += 1;
      else if ((feedback.rating ?? 0) <= 2) current.neg += 1;
      else current.neu += 1;
      themeMap.set(token, current);
    }
  }
  // Word counts, not topics: a word used once says nothing.
  const themes = Array.from(themeMap.entries())
    .filter(([, value]) => value.count >= 2)
    .map(([theme, value]) => ({
      theme,
      count: value.count,
      sentimentPositivePct: Math.round((value.pos / Math.max(value.count, 1)) * 100),
      sentimentNeutralPct: Math.round((value.neu / Math.max(value.count, 1)) * 100),
      sentimentNegativePct: Math.round((value.neg / Math.max(value.count, 1)) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const lowRatedCount = feedbacksWindow.filter((feedback) => (feedback.rating ?? 0) <= 2).length;
  const topTheme = themes[0]?.theme ?? null;
  const fiveStars = feedbacksWindow.filter((feedback) => feedback.rating === 5).length;
  const insight = {
    trend: trendSentence(reviewsCount, feedbacksPrevWindow, windowDays, isTr),
    win:
      topTheme && fiveStars * 2 >= reviewsCount
        ? isTr
          ? `Pozitif sinyal güçlü: ${topTheme} konusu öne çıkıyor.`
          : `Positive signal is strong: ${topTheme} is the leading topic.`
        : '',
    risk:
      lowRatedCount > 0
        ? isTr
          ? `${lowRatedCount} düşük puanlı yorum var; hızlı yanıt önceliği verilmeli.`
          : `${lowRatedCount} low-rated reviews need quick response priority.`
        : '',
  };

  return {
    kpis,
    volumePoints: buildVolumeSeries(feedbacksWindow, { windowDays, end: period.end, timeZone, locale }),
    platforms: platformOpens(feedbacksWindow),
    stars: starBreakdown(feedbacksWindow),
    themes,
    busy: buildBusyHours(feedbacksWindow.map((feedback) => feedback.createdAt), timeZone),
    insight,
    reviewsCount,
    windowDays,
  };
}
