'use client';

// "Kasa" — the counter screen (§60), used with a customer standing there:
// scan their card (or type the code, phone or name), then add the visit or
// give a reward; open a card for somebody who has none.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Nfc, ScanLine, Search, X } from 'lucide-react';
import { formatMemberCode, unitLabel } from '@/lib/loyalty';
import SoundToggle from '@/components/loyalty/SoundToggle';
import { unlockAudio } from '@/lib/loyalty-sound';
import NfcDialog from '@/components/panel/nfc/NfcDialog';
import { webNfcSupported } from '@/lib/web-nfc';
import EnrolDialog, { enrolStart, type EnrolStart } from './EnrolDialog';
import MemberActions, { CardCodeDialog } from './MemberActions';
import ScanDialog from './ScanDialog';
import { loyaltyFetch, loyaltyMessage, type AccessDto, type MemberDto, type ProgramDto } from './loyalty-client';

interface Props {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  program: ProgramDto;
  access: AccessDto;
  onMemberCreated: () => void;
}

/** A card served in this session and what was done last. */
interface Served {
  member: MemberDto;
  did: string | null;
}

const SERVED_MAX = 6;

export default function CounterPanel({ locale, restaurantId, restaurantName, program, access, onMemberCreated }: Props) {
  const tr = locale === 'tr';
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<MemberDto[] | null>(null);
  const [selected, setSelected] = useState<MemberDto | null>(null);
  const [served, setServed] = useState<Served[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [nfcOpen, setNfcOpen] = useState(false);
  const [nfcReady, setNfcReady] = useState(false);
  useEffect(() => setNfcReady(webNfcSupported()), []);
  const [enrol, setEnrol] = useState<EnrolStart | null>(null);
  const [newCard, setNewCard] = useState<MemberDto | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const note = useCallback((member: MemberDto, did: string | null) => {
    setServed((prev) => {
      const before = prev.find((s) => s.member.id === member.id);
      return [{ member, did: did ?? before?.did ?? null }, ...prev.filter((s) => s.member.id !== member.id)].slice(0, SERVED_MAX);
    });
  }, []);

  const pick = useCallback(
    (m: MemberDto) => {
      setSelected(m);
      note(m, null);
    },
    [note],
  );

  const search = useCallback(
    async (value: string) => {
      const q = value.trim();
      if (!q) return;
      setSearching(true);
      setError(null);
      try {
        const r = await loyaltyFetch<{ items: MemberDto[] }>(`/api/restaurants/${restaurantId}/loyalty/lookup`, { method: 'POST', body: JSON.stringify({ query: q }) });
        if (r.items.length === 1) {
          setResults(null);
          pick(r.items[0]);
          setQuery('');
        } else {
          setResults(r.items);
          setSelected(null);
        }
      } catch (err) {
        setError(loyaltyMessage(err, locale));
      } finally {
        setSearching(false);
      }
    },
    [locale, pick, restaurantId],
  );

  const scan = () => {
    // Inside the tap, so the "read" sound may play later.
    unlockAudio();
    setScanOpen(true);
  };

  const updateMember = (m: MemberDto) => {
    setSelected(m);
    setServed((prev) => prev.map((s) => (s.member.id === m.id ? { ...s, member: m } : s)));
  };

  const closeCard = () => {
    setSelected(null);
    // Ready for the next one; a phone would open its keyboard over the page.
    if (window.matchMedia('(pointer: fine)').matches) window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const typed = query.trim().length > 0;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <section className="bz-card min-w-0 p-5 sm:p-6" aria-label={tr ? 'Kasa' : 'Counter'}>
        {/* On a phone the open card has the screen for itself. */}
        <form
          className={`flex flex-wrap gap-2 ${selected ? 'max-sm:hidden' : ''}`}
          onSubmit={(e) => {
            e.preventDefault();
            void search(query);
          }}
        >
          <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-0">
            <Search size={18} className="pointer-events-none absolute left-[18px] top-1/2 -translate-y-1/2 text-pn-muted" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setError(null);
                if (!e.target.value.trim()) setResults(null);
              }}
              className="bz-input !min-h-[52px] w-full !pl-12 !pr-12"
              placeholder={tr ? 'Kart kodu, telefon ya da isim' : 'Card code, phone or name'}
              aria-label={tr ? 'Kart ara: kart kodu, telefon ya da isim' : 'Find a card: code, phone or name'}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
            />
            {typed && (
              <button
                type="button"
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-pn-muted hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                aria-label={tr ? 'Aramayı temizle' : 'Clear the search'}
                onClick={() => {
                  setQuery('');
                  setResults(null);
                  setError(null);
                  inputRef.current?.focus();
                }}
              >
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          {/* One main button: it scans, and finds as soon as something is typed. */}
          {typed ? (
            <button type="submit" className="bz-btn-primary !min-h-[52px] min-w-[116px] max-sm:flex-1" disabled={searching} aria-busy={searching || undefined}>
              {searching && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}
              {tr ? 'Bul' : 'Find'}
            </button>
          ) : (
            <button type="button" className="bz-btn-primary !min-h-[52px] min-w-[116px] max-sm:flex-1" onClick={scan} disabled={searching}>
              {searching ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <ScanLine size={18} aria-hidden="true" />}
              {tr ? 'Okut' : 'Scan'}
            </button>
          )}
          {nfcReady && (
            <button type="button" className="bz-btn !min-h-[52px] !px-4" onClick={() => setNfcOpen(true)} aria-label={tr ? 'NFC ile okut' : 'Read by NFC'}>
              <Nfc size={18} aria-hidden="true" />
            </button>
          )}
          {access.operate && (
            <button type="button" className="bz-btn !min-h-[52px]" onClick={() => setEnrol(enrolStart(query))}>
              {tr ? 'Yeni üye' : 'New member'}
            </button>
          )}
        </form>

        {error && (
          <p role="alert" className="mt-3 text-[14px] leading-[1.5] text-pn-negative">
            {error}
          </p>
        )}

        <div aria-live="polite">
          {results && results.length === 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-[15px] text-pn-ink">{tr ? 'Bu bilgiyle kart yok.' : 'There is no card with this.'}</p>
              {access.operate && (
                <button type="button" className="inline-flex min-h-[44px] items-center text-[15px] text-pn-ink underline underline-offset-4" onClick={() => setEnrol(enrolStart(query))}>
                  {tr ? 'Kart aç' : 'Open a card'}
                </button>
              )}
            </div>
          )}
        </div>

        {results && results.length > 1 && !selected && (
          <ul className="pn-list mt-3">
            {results.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => pick(m)} className="pn-list-row w-[calc(100%+24px)] text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-pn-ink">{m.name || (tr ? 'İsimsiz üye' : 'Unnamed member')}</span>
                    <span className="block truncate text-[13px] tabular-nums text-pn-muted">
                      {formatMemberCode(m.code)}
                      {m.phoneMasked ? `, ${m.phoneMasked}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-[14px] tabular-nums text-pn-ink">
                    {m.balance} {unitLabel(program.kind, m.balance, locale)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {selected && (
          <div key={selected.id} className="sm:mt-6 sm:border-t sm:border-pn-line sm:pt-6">
            <MemberActions
              locale={locale}
              restaurantId={restaurantId}
              restaurantName={restaurantName}
              program={program}
              member={selected}
              access={access}
              onChange={updateMember}
              onDone={note}
              onClose={closeCard}
            />
            <button type="button" className="bz-btn mt-5 w-full sm:hidden" onClick={scan}>
              <ScanLine size={17} aria-hidden="true" />
              {tr ? 'Sıradaki kartı okut' : 'Scan the next card'}
            </button>
          </div>
        )}
      </section>

      {/* On a phone it comes with the first card served. */}
      <section className={`bz-card p-5 sm:p-6 ${served.length === 0 ? 'max-lg:hidden' : ''}`} aria-labelledby="counter-session">
        <div className="-my-2 flex items-center justify-between gap-2">
          <h2 id="counter-session" className="text-[14px] font-medium text-pn-ink">
            {tr ? 'Bu oturumda' : 'This session'}
          </h2>
          <SoundToggle locale={locale} variant="panel" />
        </div>
        {served.length === 0 ? (
          <p className="mt-2 text-[13px] leading-[1.5] text-pn-muted">{tr ? 'İşlem yaptığınız kartlar burada durur.' : 'The cards you serve stay here.'}</p>
        ) : (
          <ul className="pn-list mt-2">
            {served.map(({ member, did }) => (
              <li key={member.id}>
                <button
                  type="button"
                  onClick={() => setSelected(member)}
                  aria-current={selected?.id === member.id || undefined}
                  className="flex min-h-[52px] w-full flex-col justify-center py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                >
                  <span className="block w-full truncate text-[14px] leading-[1.4] text-pn-ink">{member.name || formatMemberCode(member.code)}</span>
                  <span className="block w-full truncate text-[13px] leading-[1.4] text-pn-muted">
                    {did ?? (tr ? 'Kartına bakıldı' : 'Card looked at')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {scanOpen && (
        <ScanDialog
          locale={locale}
          onResult={(value) => {
            setScanOpen(false);
            setSelected(null);
            void search(value);
          }}
          onClose={() => setScanOpen(false)}
        />
      )}
      {nfcOpen && (
        <NfcDialog
          locale={locale}
          mode="read"
          title={tr ? 'Kartı NFC ile okut' : 'Read the card by NFC'}
          onRead={(value) => {
            setNfcOpen(false);
            void search(value);
          }}
          onClose={() => setNfcOpen(false)}
        />
      )}

      {enrol && (
        <EnrolDialog
          locale={locale}
          restaurantId={restaurantId}
          start={enrol}
          asksBirthday={Boolean(program.birthdayReward)}
          onClose={() => setEnrol(null)}
          onCreated={(member) => {
            setEnrol(null);
            setQuery('');
            setResults(null);
            setSelected(member);
            note(member, tr ? 'Kartı açıldı' : 'Card opened');
            setNewCard(member);
            onMemberCreated();
          }}
          onExists={(phone) => {
            setEnrol(null);
            void search(phone);
          }}
        />
      )}
      {newCard && (
        <CardCodeDialog
          locale={locale}
          restaurantId={restaurantId}
          memberId={newCard.id}
          title={tr ? 'Kart açıldı' : 'Card opened'}
          onClose={() => setNewCard(null)}
        />
      )}
    </div>
  );
}
