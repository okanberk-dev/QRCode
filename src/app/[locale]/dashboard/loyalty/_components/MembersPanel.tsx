'use client';

// Members of the loyalty card (§60): search, one filter (reward ready), sort,
// and a window with the card, its actions, its history and delete.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Loader2, Search } from 'lucide-react';
import { EmptyState, ErrorState, Modal, PulseMenu, PulseMenuItem, Segmented, useConfirmDialog } from '@/components/ui';
import { activeRewards, formatMemberCode, formatPhoneForDisplay, tierFor, unitLabel } from '@/lib/loyalty';
import MemberActions from './MemberActions';
import { loyaltyFetch, loyaltyMessage, relativeDay, type AccessDto, type MemberDto, type ProgramDto } from './loyalty-client';

interface Props {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  program: ProgramDto;
  access: AccessDto;
  refreshKey: number;
  /** Members whose balance covers a reward (page statistics). */
  readyCount: number;
  onChanged: () => void;
}

const SORTS = [
  { id: 'recent', tr: 'Son ziyaret', en: 'Last visit' },
  { id: 'visits', tr: 'En çok ziyaret', en: 'Most visits' },
  { id: 'balance', tr: 'En yüksek bakiye', en: 'Highest balance' },
  { id: 'new', tr: 'En yeni üye', en: 'Newest member' },
] as const;
type Sort = (typeof SORTS)[number]['id'];

export default function MembersPanel({ locale, restaurantId, restaurantName, program, access, refreshKey, readyCount, onChanged }: Props) {
  const tr = locale === 'tr';
  const base = `/api/restaurants/${restaurantId}/loyalty/members`;
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [ready, setReady] = useState(false);
  const [items, setItems] = useState<MemberDto[] | null>(null);
  const [total, setTotal] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<MemberDto | null>(null);
  const [confirm, ask] = useConfirmDialog();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(t);
  }, [q]);

  const load = useCallback(
    async (after?: string | null) => {
      const my = ++seq.current;
      if (after) setLoadingMore(true);
      setError(null);
      try {
        const params = new URLSearchParams({ sort, limit: '30' });
        if (query) params.set('q', query);
        if (ready) params.set('ready', '1');
        if (after) params.set('cursor', after);
        const r = await loyaltyFetch<{ items: MemberDto[]; total: number; nextCursor: string | null }>(`${base}?${params}`);
        if (my !== seq.current) return;
        setItems((prev) => (after && prev ? [...prev, ...r.items] : r.items));
        setTotal(r.total);
        setCursor(r.nextCursor);
      } catch (err) {
        if (my === seq.current) setError(loyaltyMessage(err, locale));
      } finally {
        if (my === seq.current) setLoadingMore(false);
      }
    },
    [base, locale, query, ready, sort],
  );

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const update = (m: MemberDto) => {
    setOpen(m);
    setItems((prev) => (prev ? prev.map((x) => (x.id === m.id ? m : x)) : prev));
    onChanged();
  };

  const askDelete = (m: MemberDto) => {
    setDeleteError(null);
    ask({
      title: tr ? 'Üye silinsin mi?' : 'Delete this member?',
      body: tr
        ? 'Kartı, bakiyesi ve geçmişi kalıcı olarak silinir. Müşteri verisinin silinmesini isterse bunu kullanın.'
        : 'The card, its balance and history are deleted for good. Use it when a customer asks for their data to be removed.',
      variant: 'danger',
      confirmLabel: tr ? 'Üyeyi sil' : 'Delete the member',
      cancelLabel: tr ? 'Vazgeç' : 'Cancel',
      onConfirm: async () => {
        try {
          await loyaltyFetch(`${base}/${m.id}`, { method: 'DELETE' });
          setItems((prev) => (prev ? prev.filter((x) => x.id !== m.id) : prev));
          setTotal((t) => Math.max(0, t - 1));
          setOpen(null);
          onChanged();
        } catch (err) {
          setDeleteError(loyaltyMessage(err, locale));
        }
      },
    });
  };

  const minCost = activeRewards(program.rewards)[0]?.cost ?? Infinity;
  const nameOf = (m: MemberDto) => m.name || (tr ? 'İsimsiz üye' : 'Unnamed member');
  const phoneOf = (m: MemberDto) => (access.manage && m.phone ? formatPhoneForDisplay(m.phone) : m.phoneMasked);
  const visited = (m: MemberDto) => (m.lastVisitAt ? relativeDay(m.lastVisitAt, locale) : tr ? 'Henüz gelmedi' : 'No visit yet');
  const readyLabel = tr ? 'Ödülü hazır' : 'Reward ready';
  const sortLabel = SORTS.find((s) => s.id === sort)?.[locale] ?? '';
  const filtered = Boolean(query) || ready;

  return (
    <section className="bz-card p-5 sm:p-6" aria-label={tr ? 'Üyeler' : 'Members'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <label className="relative min-w-0 flex-1 md:max-w-[380px]">
          <span className="sr-only">{tr ? 'Üye ara' : 'Search members'}</span>
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-pn-muted" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="bz-input w-full !pl-11"
            placeholder={tr ? 'İsim, telefon ya da kod' : 'Name, phone or code'}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
          />
        </label>
        <Segmented
          fill
          className="max-sm:order-last max-sm:basis-full"
          ariaLabel={tr ? 'Gösterilen üyeler' : 'Members shown'}
          value={ready ? 'ready' : 'all'}
          onChange={(id) => setReady(id === 'ready')}
          items={[
            { id: 'all', label: tr ? 'Hepsi' : 'All' },
            { id: 'ready', label: readyLabel, count: readyCount > 0 ? readyCount : null },
          ]}
        />
        <PulseMenu
          trigger={
            <button type="button" className="bz-btn ml-auto max-sm:!w-11 max-sm:!px-0" aria-label={tr ? `Sırala: ${sortLabel}` : `Sort by: ${sortLabel}`}>
              <ArrowUpDown size={16} aria-hidden="true" />
              <span className="max-sm:hidden">{sortLabel}</span>
            </button>
          }
        >
          {SORTS.map((s) => (
            <PulseMenuItem key={s.id} selected={s.id === sort} onSelect={() => setSort(s.id)}>
              {s[locale]}
            </PulseMenuItem>
          ))}
        </PulseMenu>
      </div>

      {error && items === null ? (
        <ErrorState
          title={tr ? 'Üyeler yüklenemedi' : 'The members could not be loaded'}
          body={error}
          retryLabel={tr ? 'Yeniden dene' : 'Try again'}
          onRetry={() => void load()}
        />
      ) : items === null ? (
        <ul className="pn-list mt-3" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <li key={i} className="flex items-center justify-between gap-6 py-4">
              <span className="block w-full max-w-[180px] space-y-2">
                <span className="bz-skeleton block h-3.5 w-full" />
                <span className="bz-skeleton block h-3 w-2/3" />
              </span>
              <span className="bz-skeleton block h-3.5 w-20 shrink-0" />
            </li>
          ))}
        </ul>
      ) : items.length === 0 ? (
        filtered ? (
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]">
            <p className="text-pn-ink">{tr ? 'Bu aramaya uyan üye yok.' : 'No member matches this.'}</p>
            <button
              type="button"
              className="inline-flex min-h-[44px] items-center text-pn-ink underline underline-offset-4"
              onClick={() => {
                setQ('');
                setQuery('');
                setReady(false);
              }}
            >
              {tr ? 'Filtreleri temizle' : 'Clear the filters'}
            </button>
          </div>
        ) : (
          <EmptyState
            title={tr ? 'Henüz üye yok' : 'No members yet'}
            body={tr ? 'Kasadaki kodu okutan müşteriler burada görünür.' : 'Customers who scan the code at your counter show up here.'}
          />
        )
      ) : (
        <>
          <div className="mt-3 hidden lg:block">
            <table className="bz-table w-full">
              <thead>
                <tr>
                  <th className="!pl-0">{tr ? 'Üye' : 'Member'}</th>
                  <th>{tr ? 'Kart kodu' : 'Card code'}</th>
                  <th className="text-right">{program.kind === 'stamps' ? (tr ? 'Damga' : 'Stamps') : tr ? 'Puan' : 'Points'}</th>
                  <th className="text-right">{tr ? 'Ziyaret' : 'Visits'}</th>
                  <th className="text-right">{tr ? 'Aldığı ödül' : 'Rewards used'}</th>
                  <th>{tr ? 'Son ziyaret' : 'Last visit'}</th>
                  <th className="!pr-0">
                    <span className="sr-only">{tr ? 'Durum' : 'Status'}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => {
                  const tier = tierFor(m.visits, program.tiers);
                  const under = [phoneOf(m), tier?.name].filter(Boolean).join(', ');
                  return (
                    <tr key={m.id} onClick={() => setOpen(m)} className="cursor-pointer">
                      <td className="!pl-0">
                        <button type="button" className="block max-w-[260px] truncate text-left text-[15px] text-pn-ink focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4" onClick={(e) => { e.stopPropagation(); setOpen(m); }}>
                          {nameOf(m)}
                        </button>
                        {under && <span className="block text-[13px] tabular-nums text-pn-muted">{under}</span>}
                      </td>
                      <td className="tabular-nums text-pn-muted">{formatMemberCode(m.code)}</td>
                      <td className="text-right tabular-nums">{m.balance}</td>
                      <td className="text-right tabular-nums">{m.visits}</td>
                      <td className="text-right tabular-nums">{m.rewardsRedeemed}</td>
                      <td>{visited(m)}</td>
                      <td className="!pr-0 text-right text-pn-positive">{m.balance >= minCost ? readyLabel : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="pn-list mt-2 lg:hidden">
            {items.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setOpen(m)} className="pn-list-row w-[calc(100%+24px)] text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] leading-[1.4] text-pn-ink">{nameOf(m)}</span>
                    <span className="block truncate text-[13px] leading-[1.45] text-pn-muted">{visited(m)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[15px] leading-[1.4] tabular-nums text-pn-ink">
                      {m.balance} {unitLabel(program.kind, m.balance, locale)}
                    </span>
                    {m.balance >= minCost && <span className="block text-[13px] leading-[1.45] text-pn-positive">{readyLabel}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {error && (
            <p role="alert" className="mt-3 text-[14px] text-pn-negative">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] tabular-nums text-pn-muted" role="status">
              {items.length < total
                ? tr
                  ? `${total} üyeden ${items.length} tanesi`
                  : `${items.length} of ${total} members`
                : tr
                  ? `${total} üye`
                  : `${total} ${total === 1 ? 'member' : 'members'}`}
            </p>
            {cursor && (
              <button type="button" className="bz-btn" disabled={loadingMore} aria-busy={loadingMore || undefined} onClick={() => void load(cursor)}>
                {loadingMore && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                {tr ? 'Sonraki üyeler' : 'More members'}
              </button>
            )}
          </div>
        </>
      )}

      {open && (
        <Modal title={nameOf(open)} onClose={() => setOpen(null)} size={820}>
          <MemberActions
            locale={locale}
            restaurantId={restaurantId}
            restaurantName={restaurantName}
            program={program}
            member={open}
            access={access}
            onChange={update}
            onDelete={access.manage ? () => askDelete(open) : undefined}
            titled={false}
            withHistory
          />
          {deleteError && (
            <p role="alert" className="mt-4 text-[14px] text-pn-negative">
              {deleteError}
            </p>
          )}
          <p className="mt-5 text-[13px] leading-[1.55] text-pn-muted">{joinedLine(open, tr)}</p>
        </Modal>
      )}
      {confirm}
    </section>
  );
}

/** How and when the card came to be, and what the customer agreed to. */
function joinedLine(m: MemberDto, tr: boolean): string {
  const day = new Date(m.createdAt).toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const how =
    m.joinedVia === 'staff'
      ? tr
        ? 'kasada açıldı'
        : 'at the counter'
      : m.joinedVia === 'nfc'
        ? tr
          ? 'NFC ile açıldı'
          : 'by NFC'
        : m.joinedVia === 'account'
          ? tr
            ? 'Buaze hesabıyla açıldı'
            : 'with a Buaze account'
          : tr
            ? 'QR ile açıldı'
            : 'by QR';
  const offers = m.marketingConsent ? (tr ? 'Kampanya izni var.' : 'Agreed to offers.') : tr ? 'Kampanya izni yok.' : 'Did not agree to offers.';
  const account = m.hasAccount && m.joinedVia !== 'account' ? (tr ? ' Kartı Buaze hesabında duruyor.' : ' The card is in their Buaze account.') : '';
  return tr ? `Kart ${day} tarihinde ${how}. ${offers}${account}` : `Card opened ${how} on ${day}. ${offers}${account}`;
}
