import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Download } from 'lucide-react';
import { verifyJwt } from '@/lib/auth';
import { resolveUserPayloadIdentity } from '@/lib/panel-access';
import { prisma } from '@/lib/prisma';
import { readAll } from '@/lib/db-batch';
import type { Locale } from '@/lib/translations';
import { PageHeader } from '@/components/ui';
import AnalyticsFilterBar from '@/components/dashboard/analytics/AnalyticsFilterBar';
import { AnalyticsKpiGrid, type KpiSpec } from '@/components/dashboard/analytics/AnalyticsKpiGrid';
import { BusyHoursCard } from '@/components/dashboard/analytics/BusyHoursCard';
import { AiInsightsCard } from '@/components/dashboard/analytics/AiInsightsCard';
import { TopMentionsPolarity } from '@/components/dashboard/analytics/TopMentionsPolarity';
import { PlatformsCard, PointsCard, StarsCard } from '@/components/dashboard/analytics/BreakdownCards';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import { VolumeChart } from '@/components/charts/VolumeChart';
import { RatingTrendCard } from '@/components/charts/RatingTrendCard';
import { extractThemes, getCachedThemes, MIN_COMMENTS } from '@/lib/analytics-themes';
import { extractStructuredInsight, getCachedStructuredInsight } from '@/lib/weekly-structured-insight';
import {
  calculateNPS,
  calculateNPSFromCounts,
  formatSatisfaction,
  satisfactionDisplay,
} from '@/lib/analytics-nps';
import { buildBusyHours } from '@/lib/busy-hours';
import { hasOpenAIKey } from '@/lib/openai';
import { platformOpens, starBreakdown, topPoints } from '@/lib/home-overview';
import { analyticsPeriod } from '@/lib/period-window';
import { buildVolumeSeries, ratingTrendStep, WEEKLY_AFTER_DAYS } from '@/lib/volume-series';
import {
  BACKLOG_REPLY_DAYS,
  LOW_RATING_MAX,
  computeReplyTimes,
  describeChange,
  describeRatingChange,
  formatDuration,
  hasReplyChannel,
  metricInfo,
  metricLabel,
} from '@/lib/feedback-metrics';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { getPanelRestaurants, getPanelUser } from '../_lib/panel-data';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Analitik' : 'Analytics',
    robots: { index: false, follow: false },
  };
}

function isExpectedNavigationError(error: unknown) {
  const digest = (error as { digest?: unknown })?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_');
}

interface AnalyticsPageProps {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{
    range?: string;
    platform?: string;
    branch?: string;
    restaurantId?: string;
    customStart?: string;
    customEnd?: string;
  }>;
}

export default async function AnalyticsPage(props: AnalyticsPageProps) {
  try {
    return await renderAnalyticsPage(props);
  } catch (error) {
    if (!isExpectedNavigationError(error)) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;
      console.error('[AnalyticsPage] Server render failed', { message, stack });
    }
    throw error;
  }
}

async function renderAnalyticsPage({ params, searchParams }: AnalyticsPageProps) {
  const { locale } = await params;
  const sp = await searchParams;
  const isTr = locale === 'tr';
  const lang = isTr ? 'tr' : 'en';
  const fmt = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');

  const cookieStore = await cookies();
  const token = cookieStore.get('user_token')?.value;
  if (!token) redirect(`/${locale}/auth/login`);

  const payload = await verifyJwt(token);
  if (!payload || typeof payload.userId !== 'string') redirect(`/${locale}/auth/login`);

  // Request-memoised (React cache): on a hard load the dashboard layout has
  // already read the user and the business list. Team members included: the
  // same scope the API layer resolves (CLAUDE.md §38.240).
  const userRow = await getPanelUser(payload.userId);
  if (!userRow) redirect(`/${locale}/auth/login`);
  const identity = resolveUserPayloadIdentity({
    userId: payload.userId,
    role: payload.role,
    email: payload.email,
  });
  const restaurants = await getPanelRestaurants(identity.userId, identity.role, identity.email);

  const timeZone = resolveDisplayTimeZone();
  const now = new Date();
  // Whole calendar days in the business's time zone, so the numbers above
  // the charts are the sum of their bars (lib/period-window.ts).
  const period = analyticsPeriod(sp, now, timeZone);
  const platformFilter = sp.platform && sp.platform !== 'all' ? sp.platform : null;
  const branchFilter = sp.branch && sp.branch !== 'all' ? sp.branch : null;

  // The panel works on one business at a time: the shell's business switcher
  // writes `?restaurantId` (whitelisted against the scope here). Without a
  // valid one this is the first active business, the one the switcher
  // selects by default (same rule as the dashboard home).
  const ownedIds = restaurants.map((r) => r.id);
  const selectedRestaurantId =
    sp.restaurantId && ownedIds.includes(sp.restaurantId)
      ? sp.restaurantId
      : (restaurants.find((r) => r.isActive)?.id ?? null);
  const restaurantIds = selectedRestaurantId ? [selectedRestaurantId] : ownedIds;
  const scoped = restaurants.filter((r) => restaurantIds.includes(r.id));

  const baseWhere = {
    restaurantId: { in: restaurantIds },
    ...(platformFilter ? { platform: platformFilter } : {}),
    ...(branchFilter ? { branch: branchFilter } : {}),
  } as const;

  const [rows, prevRatings, branchRows, backlogReplyRows] = await readAll([
    // Every rating of the period: all cards below are worked out from these.
    prisma.feedback.findMany({
      where: { ...baseWhere, createdAt: { gte: period.start, lte: period.end } },
      select: {
        id: true,
        restaurantId: true,
        rating: true,
        platform: true,
        tableNumber: true,
        comment: true,
        createdAt: true,
        email: true,
        redirected: true,
        replies: {
          select: { createdAt: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    }),
    // The period before, by star: count, average and satisfaction of the
    // KPI changes (§58).
    prisma.feedback.groupBy({
      by: ['rating'],
      where: { ...baseWhere, createdAt: { gte: period.prevStart, lte: period.prevEnd } },
      _count: { _all: true },
    }),
    // Branches for the filter: those of the business in scope, whatever the
    // current branch filter is, so another one can be picked.
    prisma.feedback.findMany({
      where: { restaurantId: { in: restaurantIds }, branch: { not: null } },
      distinct: ['branch'],
      select: { branch: true },
      take: 50,
    }),
    // Replies written in the period to feedback from before it: counted as
    // backlog replies, kept out of the reply-time median (§58).
    prisma.feedbackReply.findMany({
      where: {
        createdAt: { gte: period.start, lte: period.end },
        feedback: { ...baseWhere, redirected: false, createdAt: { lt: period.start } },
      },
      select: { feedbackId: true, createdAt: true, feedback: { select: { createdAt: true } } },
      take: 2000,
    }),
  ]);

  const branches = branchRows
    .map((r) => r.branch as string)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, isTr ? 'tr-TR' : 'en-US'));
  // Keep an active branch filter selectable (and clearable) even when the
  // business in scope has no reviews from it.
  if (branchFilter && !branches.includes(branchFilter)) branches.push(branchFilter);

  // ---- Header ----
  const dayFmt = new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-GB', {
    timeZone,
    day: 'numeric',
    month: 'long',
    ...(period.days > 300 ? { year: 'numeric' } : {}),
  });
  const dates = `${dayFmt.format(period.start)} – ${dayFmt.format(period.end)}`;
  const scopeLabel =
    scoped.length === 1
      ? scoped[0].name
      : scoped.length > 1
        ? isTr
          ? `tüm işletmeler (${scoped.length})`
          : `all businesses (${scoped.length})`
        : '';

  // CSV report: the same business, period and filters as the page. The
  // business is the resolved one, so the file never silently widens to every
  // business when the address has no `?restaurantId` yet.
  const exportQuery = new URLSearchParams();
  for (const key of ['range', 'platform', 'branch', 'customStart', 'customEnd'] as const) {
    const value = sp[key];
    if (typeof value === 'string' && value) exportQuery.set(key, value);
  }
  if (selectedRestaurantId) exportQuery.set('restaurantId', selectedRestaurantId);
  if (!isTr) exportQuery.set('locale', 'en');
  const exportQs = exportQuery.toString();
  const exportHref = `/api/dashboard/analytics/export${exportQs ? `?${exportQs}` : ''}`;
  const withBusiness = (path: string) =>
    `/${locale}/dashboard/${path}${selectedRestaurantId ? `?restaurantId=${encodeURIComponent(selectedRestaurantId)}` : ''}`;

  // ---- Headline numbers (definitions: lib/feedback-metrics.ts, §58) ----
  // Ratings = every QR rating (redirects included); feedback = private form.
  const total = rows.length;
  const prevCounts = prevRatings.map((g) => ({ rating: g.rating ?? 0, count: g._count._all }));
  const prevTotal = prevCounts.reduce((n, g) => n + g.count, 0);
  const prevAverage = prevTotal > 0 ? prevCounts.reduce((s, g) => s + g.rating * g.count, 0) / prevTotal : null;
  const feedbackRows = rows.filter((f) => !f.redirected);
  const redirects = total - feedbackRows.length;
  const average = total > 0 ? rows.reduce((s, f) => s + (f.rating ?? 0), 0) / total : 0;
  const dec = (v: number, digits: number) => v.toFixed(digits).replace('.', isTr ? ',' : '.');
  const happiness = calculateNPS(rows.map((f) => ({ rating: f.rating ?? 0 })));
  const satisfaction = satisfactionDisplay(happiness, isTr);
  const prevHappiness = calculateNPSFromCounts(prevCounts);
  const happinessMove = happiness.npsScore - prevHappiness.npsScore;
  // Only feedback with an e-mail can be answered (§58), so the answered share
  // is of those; a reply that was sent always counts.
  const answerable = feedbackRows.filter(
    (f) => (f.rating ?? 0) <= LOW_RATING_MAX && (hasReplyChannel(f.email) || f.replies.length > 0),
  );
  const answered = answerable.filter((f) => f.replies.length > 0).length;
  const replyStats = computeReplyTimes(
    [
      ...feedbackRows.map((f) => ({ createdAt: f.createdAt, firstReplyAt: f.replies[0]?.createdAt ?? null })),
      ...backlogReplyRows.map((r) => ({ createdAt: r.feedback.createdAt, firstReplyAt: r.createdAt })),
    ],
    { start: period.start, end: new Date(period.end.getTime() + 1) },
  );
  const backlogCount = new Set(
    backlogReplyRows
      .filter((r) => r.createdAt.getTime() - r.feedback.createdAt.getTime() > BACKLOG_REPLY_DAYS * 86_400_000)
      .map((r) => r.feedbackId),
  ).size;
  // The business's own target (Business → Profile); the average of the
  // targets when more than one business is shown, 4.0 when none is set.
  const targets = scoped.map((r) => r.targetRating).filter((t): t is number => typeof t === 'number');
  const target = targets.length > 0 ? Math.round((targets.reduce((a, b) => a + b, 0) / targets.length) * 10) / 10 : 4;

  const kpis: KpiSpec[] = [
    {
      label: metricLabel('ratings', isTr),
      info: metricInfo('ratings', isTr),
      value: fmt(total),
      change: prevTotal > 0 ? describeChange(total, prevTotal, { isTr }) : null,
      changeNote:
        prevTotal > 0
          ? isTr
            ? `önceki dönemde ${fmt(prevTotal)}`
            : `${fmt(prevTotal)} in the period before`
          : isTr
            ? 'Önceki dönemde puan yok'
            : 'No ratings in the period before',
      subtitle: isTr
        ? `${fmt(redirects)} yönlendirme, ${fmt(feedbackRows.length)} geri bildirim`
        : `${fmt(redirects)} redirects, ${fmt(feedbackRows.length)} feedback`,
    },
    {
      label: metricLabel('avgRating', isTr),
      info: metricInfo('avgRating', isTr),
      value: average > 0 ? dec(average, 2) : '—',
      change: describeRatingChange(average || null, prevAverage, isTr),
      changeNote:
        average > 0 && prevAverage
          ? isTr
            ? `önceki dönemde ${dec(prevAverage, 2)}`
            : `${dec(prevAverage, 2)} in the period before`
          : undefined,
      subtitle:
        average > 0
          ? average >= target
            ? isTr
              ? `Hedefinizin (${dec(target, 1)}) üstünde`
              : `Above your target of ${dec(target, 1)}`
            : isTr
              ? `Hedefinizin (${dec(target, 1)}) altında`
              : `Below your target of ${dec(target, 1)}`
          : undefined,
    },
    {
      // "NPS" in plain words (2026-11-28): happy share minus unhappy share.
      label: metricLabel('satisfaction', isTr),
      info: metricInfo('satisfaction', isTr),
      value: satisfaction?.value ?? '—',
      ...(satisfaction && prevHappiness.total > 0
        ? {
            change:
              happinessMove === 0
                ? { text: isTr ? 'Değişim yok' : 'No change', arrow: '' as const, tone: 'neutral' as const }
                : {
                    text: fmt(Math.abs(happinessMove)),
                    arrow: happinessMove > 0 ? ('↑' as const) : ('↓' as const),
                    tone: happinessMove > 0 ? ('good' as const) : ('bad' as const),
                  },
            changeNote: isTr
              ? `önceki dönemde ${formatSatisfaction(prevHappiness.npsScore)}`
              : `${formatSatisfaction(prevHappiness.npsScore)} in the period before`,
          }
        : {}),
      subtitle: satisfaction?.subtitle ?? (isTr ? 'Bu dönemde puan yok' : 'No ratings in this period'),
    },
    {
      label: metricLabel('replyTime', isTr),
      info: metricInfo('replyTime', isTr),
      value: replyStats.medianMs !== null ? formatDuration(replyStats.medianMs, isTr) : '—',
      subtitle: [
        answerable.length === 0
          ? isTr
            ? 'Bu dönemde yanıt bekleyen düşük puan yok'
            : 'No low rating waits for a reply in this period'
          : answered === 0
            ? isTr
              ? `${fmt(answerable.length)} düşük puan yanıtınızı bekliyor`
              : `${fmt(answerable.length)} low ${answerable.length === 1 ? 'rating waits' : 'ratings wait'} for your reply`
            : isTr
              ? `Yanıt verilebilen ${fmt(answerable.length)} düşük puandan ${fmt(answered)} tanesi yanıtlandı`
              : `${fmt(answered)} of ${fmt(answerable.length)} low ratings you can answer were answered`,
        backlogCount > 0
          ? isTr
            ? `${fmt(backlogCount)} eski kayda verilen yanıt ayrı sayılır`
            : `${fmt(backlogCount)} replies to older feedback are counted apart`
          : '',
      ]
        .filter(Boolean)
        .join('. '),
    },
  ];

  // ---- Charts ----
  const overviewRows = rows.map((f) => ({
    createdAt: f.createdAt,
    rating: f.rating,
    redirected: f.redirected,
    platform: f.platform,
    tableNumber: f.tableNumber,
  }));
  const seriesOptions = { windowDays: period.days, end: period.end, timeZone, locale: lang } as const;
  const volumePoints = buildVolumeSeries(overviewRows, seriesOptions);
  const trendStep = ratingTrendStep(period.days);
  const trendPoints = buildVolumeSeries(overviewRows, { ...seriesOptions, step: trendStep });
  const weekly = period.days > WEEKLY_AFTER_DAYS;

  // ---- AI analytics (paid module; §5.2, §15) ----
  const aiRestaurantIds = new Set(restaurants.filter((r) => r.aiAnalyticsEnabled).map((r) => r.id));
  const aiAvailable = restaurantIds.some((id) => aiRestaurantIds.has(id));
  const comments = feedbackRows
    .filter((f) => typeof f.restaurantId === 'string' && aiRestaurantIds.has(f.restaurantId))
    .filter((f): f is typeof f & { comment: string } => typeof f.comment === 'string' && f.comment.trim().length > 0)
    .map((f) => ({ rating: f.rating, comment: f.comment }));
  const themesCacheKey = [
    'v58',
    userRow.id,
    restaurantIds.length > 1 ? 'all' : restaurantIds[0] || 'none',
    period.range === 'custom' ? `${sp.customStart}_${sp.customEnd}` : period.range,
    platformFilter || 'all',
    branchFilter || 'all',
  ].join(':');
  // The three insights are written once a week, over the current week's page.
  const isoWeekKey = (() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 4 - (d.getDay() || 7));
    const year = d.getFullYear();
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
    return `${year}-W${week}`;
  })();
  const insightCacheKey = `analytics-structured:v58:${userRow.id}:${restaurantIds.join(',')}:${isoWeekKey}`;
  const ratingDistribution: Record<number, number> = {};
  for (const f of feedbackRows) {
    const r = f.rating ?? 0;
    if (r >= 1 && r <= 5) ratingDistribution[r] = (ratingDistribution[r] ?? 0) + 1;
  }
  // Never wait for the model (§58): cached results render now; a miss starts
  // the call in the background and the next visit shows it.
  const cachedThemes = aiAvailable ? await getCachedThemes(themesCacheKey) : null;
  const cachedInsight = aiAvailable ? getCachedStructuredInsight(insightCacheKey) : null;
  if (aiAvailable && !cachedThemes) {
    void extractThemes(comments, lang, themesCacheKey, userRow.id).catch(() => {});
  }
  if (aiAvailable && !cachedInsight) {
    void extractStructuredInsight({ comments, ratingDistribution }, lang, insightCacheKey, userRow.id).catch(() => {});
  }
  const insight = cachedInsight ?? { trend: '', win: '', risk: '' };
  const hasInsight = [insight.trend, insight.win, insight.risk].some((text) => text.trim());

  return (
    <div className="mx-auto max-w-[1280px] space-y-2.5 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        title={isTr ? 'Analitik' : 'Analytics'}
        subtitle={scopeLabel ? `${dates}, ${scopeLabel}` : dates}
        actions={
          <a
            href={exportHref}
            download
            className="bz-btn"
            title={isTr ? 'Bu dönemin bütün puanları, Excel ile açılır (CSV)' : 'Every rating of this period, opens in Excel (CSV)'}
          >
            <Download size={16} aria-hidden="true" />
            {isTr ? 'Raporu indir' : 'Download report'}
          </a>
        }
      />

      <AnalyticsFilterBar isTr={isTr} branches={branches} />

      <AnalyticsKpiGrid kpis={kpis} isTr={isTr} />

      <VolumeChart
        title={
          weekly
            ? isTr
              ? 'Haftalara göre puanlar'
              : 'Ratings per week'
            : isTr
              ? 'Günlere göre puanlar'
              : 'Ratings per day'
        }
        ranges={[{ key: 'period', label: dates, points: volumePoints }]}
        isTr={isTr}
      />

      <div className="grid gap-2.5 lg:grid-cols-2">
        <RatingTrendCard points={trendPoints} step={trendStep} target={target} isTr={isTr} />
        <StarsCard stars={starBreakdown(overviewRows)} isTr={isTr} />
        <PointsCard points={topPoints(overviewRows, 5)} href={withBusiness('qr')} isTr={isTr} />
        <PlatformsCard platforms={platformOpens(overviewRows)} href={withBusiness('platforms')} isTr={isTr} limit={6} />
      </div>

      <BusyHoursCard busy={buildBusyHours(rows.map((f) => f.createdAt), timeZone)} isTr={isTr} />

      {/* AI analytics: a paid module after the trial. Off for every shown
          business: said once instead of two empty cards. */}
      {aiAvailable ? (
        <>
          <ModuleTrialNote module="aiAnalytics" locale={lang} />
          <div className={`grid gap-2.5 ${hasInsight ? 'lg:grid-cols-2' : ''}`}>
            <TopMentionsPolarity
              themes={cachedThemes?.themes ?? []}
              state={comments.length < MIN_COMMENTS ? 'few' : cachedThemes || !hasOpenAIKey() ? 'ready' : 'working'}
              commentCount={comments.length}
              minComments={MIN_COMMENTS}
              isTr={isTr}
            />
            {hasInsight && <AiInsightsCard trend={insight.trend} win={insight.win} risk={insight.risk} isTr={isTr} />}
          </div>
        </>
      ) : (
        restaurantIds.length > 0 && <PlanLockedNotice module="aiAnalytics" locale={lang} />
      )}
    </div>
  );
}
