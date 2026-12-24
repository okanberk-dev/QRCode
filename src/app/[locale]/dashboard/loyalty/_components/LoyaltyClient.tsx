'use client';

// Loyalty card page (CLAUDE.md §60). Follows the shell's business switcher;
// no card yet → setup wizard, which ends on the join code; with a card →
// Kasa / Üyeler / Program / Müşteri paneli / QR ve paylaş. The till comes
// first: it is used with a customer standing there.
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Download, Gift } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Tabs } from '@/components/ui';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import type { LoyaltyTemplate } from '@/lib/loyalty';
import CounterPanel from './CounterPanel';
import LoyaltyNumbers from './LoyaltyNumbers';
import { PauseCard, PublishCard } from './PublishCard';
import { BranchesCard, JoinChainCard, type ChainDto, type ChainOption } from './ChainPanels';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import type { PortalBusinessDto } from '@/lib/loyalty-server';
import { readLoyaltyTab, type LoyaltyTab } from './loyalty-tabs';
import { loyaltyFetch, loyaltyMessage, type AccessDto, type ProgramDto, type StatsDto } from './loyalty-client';

// The till is what the page opens on; the rest loads when it is asked for.
const Waiting = () => <div className="bz-card h-64" aria-busy="true" />;
const MembersPanel = dynamic(() => import('./MembersPanel'), { loading: Waiting });
const ProgramEditor = dynamic(() => import('./ProgramEditor'), { loading: Waiting });
const WinbackCard = dynamic(() => import('./WinbackCard'));
const PortalEditor = dynamic(() => import('./PortalEditor'), { loading: Waiting });
const SharePanel = dynamic(() => import('./SharePanel'), { loading: Waiting });
const CardLive = dynamic(() => import('./SharePanel').then((m) => m.CardLive), { loading: Waiting });
const SetupWizard = dynamic(() => import('./SetupWizard'), { loading: Waiting });

export interface LoyaltyPageData {
  restaurantId: string;
  program: ProgramDto | null;
  stats: StatsDto | null;
  /** Contact details for the customer-panel preview. */
  business: PortalBusinessDto | null;
  access: AccessDto;
  moduleEnabled: boolean;
  baseUrl: string;
  suggestedTemplate: LoyaltyTemplate['key'];
  /** Chain card (§61): null without a program. */
  chain: ChainDto | null;
  /** The owner's other cards this business can join as a branch (no program yet). */
  chainOptions: ChainOption[];
}

const WRAP = 'mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4';

export default function LoyaltyClient({
  locale,
  restaurants,
  initialActiveRestaurantId,
  initial,
  initialTab,
}: {
  locale: 'tr' | 'en';
  restaurants: Array<{ id: string; name: string; category: string | null }>;
  initialActiveRestaurantId: string | null;
  initial: LoyaltyPageData | null;
  initialTab: LoyaltyTab;
}) {
  const tr = locale === 'tr';
  const { activeId, ready } = useActiveBusinessSelection(restaurants, initialActiveRestaurantId);
  const [cache, setCache] = useState<Record<string, LoyaltyPageData>>(() => (initial ? { [initial.restaurantId]: initial } : {}));
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [tab, setTabState] = useState<LoyaltyTab>(initialTab);
  /** Forms that were opened stay mounted: a look at another tab must not lose what was typed. */
  const [opened, setOpened] = useState<ReadonlySet<LoyaltyTab>>(() => new Set([initialTab]));
  const [membersKey, setMembersKey] = useState(0);
  /** The wizard has just published the card of this business. */
  const [justLive, setJustLive] = useState<string | null>(null);
  const data = activeId ? cache[activeId] ?? null : null;
  const restaurant = restaurants.find((r) => r.id === activeId) ?? null;
  const restaurantName = restaurant?.name ?? '';
  const isBranch = Boolean(data?.chain?.isBranch);
  // A branch never edits the card: those tabs live at the home business.
  const visibleTab: LoyaltyTab = isBranch && (tab === 'program' || tab === 'portal') ? 'counter' : tab;

  const setTab = (next: LoyaltyTab) => {
    setTabState(next);
    setOpened((prev) => (prev.has(next) ? prev : new Set([...prev, next])));
    // The address only: the page is already here (no server round trip).
    const url = new URL(window.location.href);
    if (next === 'counter') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
  };

  useEffect(() => {
    if (!ready || !activeId || cache[activeId]) return;
    let alive = true;
    setError(null);
    loyaltyFetch<Omit<LoyaltyPageData, 'restaurantId'>>(`/api/restaurants/${activeId}/loyalty`)
      .then((r) => alive && setCache((c) => ({ ...c, [activeId]: { ...r, restaurantId: activeId } })))
      .catch((err) => alive && setError(loyaltyMessage(err, locale)));
    return () => {
      alive = false;
    };
  }, [activeId, cache, locale, ready, retry]);

  const patch = (change: Partial<LoyaltyPageData>) => {
    if (activeId) setCache((c) => ({ ...c, [activeId]: { ...c[activeId], ...change } }));
  };
  const refreshStats = () => {
    if (!activeId) return;
    loyaltyFetch<Omit<LoyaltyPageData, 'restaurantId'>>(`/api/restaurants/${activeId}/loyalty`)
      .then((r) => setCache((c) => ({ ...c, [activeId]: { ...r, restaurantId: activeId } })))
      .catch(() => undefined);
  };

  const program = data?.program ?? null;
  const stats = data?.stats ?? null;
  const live = Boolean(data?.moduleEnabled && program && justLive !== activeId);

  const state = (() => {
    if (!live || !program || !stats) return undefined;
    if (!program.isActive) return tr ? 'Kart yayında değil.' : 'The card is not published.';
    if (stats.members === 0) return tr ? 'Henüz üye yok.' : 'No members yet.';
    const members = tr ? `${stats.members} üye` : `${stats.members} ${stats.members === 1 ? 'member' : 'members'}`;
    if (stats.rewardReady === 0) return `${members}.`;
    return tr ? `${members}, ${stats.rewardReady} üyenin ödülü hazır.` : `${members}, ${stats.rewardReady} with a reward ready.`;
  })();

  const header = (
    <PageHeader
      title={tr ? 'Sadakat kartı' : 'Loyalty card'}
      subtitle={state}
      description={live ? undefined : tr ? 'Müşteri kartını telefonunda taşır, siz kasada damga ya da puan eklersiniz.' : 'Customers carry the card on their phone; you add stamps or points at the counter.'}
      more={
        live && data?.access.manage && stats && stats.members > 0
          ? [{ id: 'table', label: tr ? 'Tabloyu indir' : 'Download table', icon: Download, href: `/api/restaurants/${data.restaurantId}/loyalty/members/export` }]
          : undefined
      }
    />
  );

  if (restaurants.length === 0) {
    return (
      <div className={WRAP}>
        {header}
        <EmptyState
          icon={<Gift size={22} />}
          title={tr ? 'Önce işletmenizi ekleyin' : 'Add your business first'}
          body={tr ? 'Sadakat kartı bir işletmeye bağlıdır.' : 'A loyalty card belongs to a business.'}
          action={
            <a href={`/${locale}/dashboard/restaurants/new`} className="bz-btn-primary">
              {tr ? 'İşletme ekle' : 'Add a business'}
            </a>
          }
        />
      </div>
    );
  }

  return (
    <div className={WRAP}>
      {header}

      {!data ? (
        error ? (
          <ErrorState
            title={tr ? 'Sadakat kartı yüklenemedi' : 'The loyalty card could not be loaded'}
            body={error}
            retryLabel={tr ? 'Yeniden dene' : 'Try again'}
            onRetry={() => setRetry((n) => n + 1)}
          />
        ) : (
          <div className="space-y-3" aria-busy="true">
            <div className="bz-skeleton h-[42px] w-full max-w-[520px] !rounded-full" />
            <div className="bz-card h-40" />
          </div>
        )
      ) : !data.moduleEnabled ? (
        <PlanLockedNotice
          module="loyalty"
          locale={locale}
          businessName={restaurant?.name}
          showForViewers
          note={tr ? 'Mevcut üyeler ve bakiyeler silinmez.' : 'Existing members and balances are kept.'}
        />
      ) : !program ? (
        data.access.manage ? (
          <SetupWizard
            key={`wizard-${activeId}`}
            locale={locale}
            restaurantId={data.restaurantId}
            restaurantName={restaurantName}
            suggested={data.suggestedTemplate}
            onSaved={(saved, savedStats) => {
              patch({ program: saved, stats: savedStats });
              if (saved.isActive) setJustLive(activeId);
              else setTab('program');
              refreshStats();
            }}
            intro={
              data.chainOptions.length > 0 ? (
                <JoinChainCard locale={locale} restaurantId={data.restaurantId} restaurantName={restaurantName} options={data.chainOptions} onJoined={refreshStats} />
              ) : undefined
            }
          />
        ) : (
          <EmptyState
            icon={<Gift size={22} />}
            title={tr ? 'Henüz sadakat kartı yok' : 'No loyalty card yet'}
            body={tr ? 'Kartı işletme sahibi ya da yönetici kurar.' : 'The owner or a manager sets it up.'}
          />
        )
      ) : justLive === activeId ? (
        <CardLive
          locale={locale}
          restaurantName={restaurantName}
          program={program}
          baseUrl={data.baseUrl}
          actions={
            <button
              type="button"
              className="bz-btn"
              onClick={() => {
                setTab('counter');
                setJustLive(null);
              }}
            >
              {tr ? 'Kasayı aç' : 'Open the counter'}
            </button>
          }
        />
      ) : (
        <>
          <Tabs
            ariaLabel={tr ? 'Sadakat kartı bölümleri' : 'Loyalty sections'}
            active={visibleTab}
            onChange={(id) => setTab(readLoyaltyTab(id))}
            items={[
              { id: 'counter', label: tr ? 'Kasa' : 'Counter' },
              { id: 'members', label: tr ? 'Üyeler' : 'Members', count: stats?.members },
              ...(isBranch
                ? []
                : [
                    { id: 'program', label: 'Program' },
                    { id: 'portal', label: tr ? 'Müşteri paneli' : 'Customer page' },
                  ]),
              { id: 'share', label: tr ? 'QR ve paylaş' : 'QR and share' },
            ]}
          />

          <div className="mt-3 space-y-3 sm:mt-4">
            {!program.isActive && !isBranch && (
              <PublishCard
                locale={locale}
                restaurantId={data.restaurantId}
                program={program}
                canManage={data.access.manage}
                onSaved={(saved, savedStats) => patch({ program: saved, stats: savedStats })}
              />
            )}

            {visibleTab === 'counter' && (
              <>
                {program.isActive ? (
                  <CounterPanel
                    key={`counter-${activeId}`}
                    locale={locale}
                    restaurantId={data.restaurantId}
                    restaurantName={restaurantName}
                    program={program}
                    access={data.access}
                    onMemberCreated={() => {
                      setMembersKey((k) => k + 1);
                      refreshStats();
                    }}
                  />
                ) : (
                  isBranch && <p className="bz-card p-5 text-[15px] text-pn-ink sm:p-6">{tr ? 'Kart şu anda yayında değil, kasa kapalı.' : 'The card is not published right now, so the counter is closed.'}</p>
                )}
                {stats && stats.members > 0 && <LoyaltyNumbers locale={locale} stats={stats} />}
              </>
            )}
            {visibleTab === 'members' && (
              <MembersPanel
                key={`members-${activeId}`}
                locale={locale}
                restaurantId={data.restaurantId}
                restaurantName={restaurantName}
                program={program}
                access={data.access}
                refreshKey={membersKey}
                readyCount={stats?.rewardReady ?? 0}
                onChanged={refreshStats}
              />
            )}
            {!isBranch && opened.has('program') && (
              <div hidden={visibleTab !== 'program'} className="space-y-3">
                <ProgramEditor
                  key={`edit-${activeId}`}
                  locale={locale}
                  restaurantId={data.restaurantId}
                  restaurantName={restaurantName}
                  program={program}
                  kindLocked={(stats?.members ?? 0) > 0}
                  canManage={data.access.manage}
                  onSaved={(saved, savedStats) => patch({ program: saved, stats: savedStats })}
                />
                <div className="space-y-3 lg:mr-[372px]">
                  <WinbackCard key={`winback-${activeId}`} locale={locale} restaurantId={data.restaurantId} canManage={data.access.manage} />
                  <BranchesCard
                    key={`branches-${activeId}`}
                    locale={locale}
                    restaurantId={data.restaurantId}
                    homeName={restaurantName}
                    canManage={data.access.manage}
                    onChanged={(chain) => patch({ chain })}
                  />
                  {program.isActive && data.access.manage && (
                    <PauseCard
                      locale={locale}
                      restaurantId={data.restaurantId}
                      program={program}
                      onSaved={(saved, savedStats) => patch({ program: saved, stats: savedStats })}
                    />
                  )}
                </div>
              </div>
            )}
            {!isBranch && opened.has('portal') && (
              <div hidden={visibleTab !== 'portal'}>
                <PortalEditor
                  key={`portal-${activeId}`}
                  locale={locale}
                  restaurantId={data.restaurantId}
                  program={program}
                  business={data.business}
                  baseUrl={data.baseUrl}
                  canManage={data.access.manage}
                  onSaved={(saved) => patch({ program: saved })}
                />
              </div>
            )}
            {visibleTab === 'share' && (
              <SharePanel locale={locale} restaurantId={data.restaurantId} restaurantName={restaurantName} program={program} baseUrl={data.baseUrl} />
            )}

            {isBranch && data.chain && (
              <p className="px-1 text-[13px] leading-[1.55] text-pn-muted">
                {tr
                  ? `Kasa ve üyeler ${data.chain.homeName} ile ortak. Kart, ödüller ve müşteri paneli oradan yönetilir.`
                  : `The counter and members are shared with ${data.chain.homeName}. The card, rewards and customer page are managed there.`}
              </p>
            )}
          </div>
        </>
      )}

      {/* During the trial: which plan keeps the card on afterwards. */}
      {data?.moduleEnabled && <ModuleTrialNote module="loyalty" locale={locale} className="mt-6 px-1" />}
    </div>
  );
}
