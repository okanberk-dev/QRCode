'use client';

// Denetim Merkezi — "Hazır şablonlar" sekmesi (spec §3.1). Eski ayrı
// `/audits/catalog` sayfasının yerini alır: katalog sunucudan bir kez gelir,
// süzme tarayıcıda yapılır (iskelet / ek istek yok).
//
// Üç parça (liste sayfası tek araç çubuğu kurabilsin diye):
//   • `useReadyTemplatesFilter` — süzgeç durumu + süzülmüş liste.
//   • `ReadyTemplatesFilters` — araç çubuğuna giden seçiciler (Tür / Sektör /
//     Dil). Tek seçeneği kalan seçici gösterilmez.
//   • varsayılan dışa aktarım — şablon kartları + boş durumlar.
//
// Satır: ad + tür ve madde sayısı. Ada dokununca maddeler açılır; "Kullan"
// (yazma yetkisi olanlar) listeyi kopyalar, yayınlar ve linkini getirir.

import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { EmptyState, PulseSelect } from '@/components/ui';
import { getTranslations, type Locale } from '@/lib/translations';
import { AUDIT_SECTORS, type AuditSector } from '@/lib/audits/types';
import type { AuditKind } from '@/lib/audits/kind';
import type { CatalogTemplateRow } from '@/lib/audits/queries';
import TemplatePreviewModal from './TemplatePreviewModal';
import {
  groupCatalogBySector,
  itemsCount,
  kindLabel,
  sortCatalogRows,
} from './audit-ui';

type KindFilter = 'all' | AuditKind;
type SectorMode = 'mine' | 'all';

// ─── Süzgeç durumu ──────────────────────────────────────────────────────

export interface ReadyTemplatesFilter {
  /** Katalogda hiç şablon yok (süzgeçler gizlenir, kendi boş durumu çıkar). */
  catalogEmpty: boolean;
  kind: KindFilter;
  setKind: (v: KindFilter) => void;
  /** Seçili dilde iki tür de varsa. */
  showKind: boolean;
  sectorMode: SectorMode;
  setSectorMode: (v: SectorMode) => void;
  /** İşletmenin sektöründe de başka sektörde de şablon varsa. */
  showSector: boolean;
  sectorLabel: string;
  /** Katalogda birden çok dil varsa seçili dil; yoksa null. */
  lang: string | null;
  setLang: (v: string) => void;
  langs: string[];
  /** Katalog yalnız Türkçe (EN arayüzde not düşülür). */
  turkishOnly: boolean;
  /** `sectorMode === 'mine'` iken düz liste. */
  flat: CatalogTemplateRow[];
  /** `sectorMode === 'all'` iken sektöre göre gruplar. */
  groups: Array<{ sector: AuditSector; rows: CatalogTemplateRow[] }>;
  /** Süzgeç değiştirilmiş mi (boş durumda "temizle" için). */
  filtered: boolean;
  reset: () => void;
}

export function useReadyTemplatesFilter(
  catalog: CatalogTemplateRow[],
  locale: Locale,
  businessSector: AuditSector,
): ReadyTemplatesFilter {
  const t = getTranslations(locale);
  const [kind, setKind] = useState<KindFilter>('all');
  const [sectorMode, setSectorMode] = useState<SectorMode>('mine');
  const [lang, setLang] = useState<string>(locale);

  const langs = useMemo(() => Array.from(new Set(catalog.map((c) => c.locale))).sort(), [catalog]);
  const multiLocale = langs.length > 1;
  const turkishOnly = !multiLocale && langs[0] === 'tr';

  // Dil seçici yalnız katalogda >1 dil varsa; varsayılan arayüz dili (yoksa ilk dil).
  const effectiveLang = multiLocale
    ? langs.includes(lang)
      ? lang
      : langs.includes(locale)
        ? locale
        : langs[0]
    : null;

  const inLang = useMemo(
    () => (effectiveLang ? catalog.filter((c) => c.locale === effectiveLang) : catalog),
    [catalog, effectiveLang],
  );
  // Seçili dilde yalnız tek tür varsa tür seçicisi gizli ve süzme yapılmaz.
  const showKind = useMemo(() => new Set(inLang.map((c) => c.kind)).size > 1, [inLang]);
  const effectiveKind: KindFilter = showKind ? kind : 'all';
  const inKind = useMemo(
    () => (effectiveKind === 'all' ? inLang : inLang.filter((c) => c.kind === effectiveKind)),
    [inLang, effectiveKind],
  );

  const mineCount = useMemo(
    () => inKind.filter((c) => c.sector === businessSector).length,
    [inKind, businessSector],
  );
  const otherCount = inKind.length - mineCount;
  // İşletmenin sektöründe şablon yoksa kendiliğinden tümü; başka sektör yoksa
  // gruplamaya gerek yok (düz liste).
  const effectiveSectorMode: SectorMode = mineCount === 0 ? 'all' : otherCount === 0 ? 'mine' : sectorMode;
  const showSector = mineCount > 0 && otherCount > 0;

  const flat = useMemo(
    () =>
      effectiveSectorMode === 'mine'
        ? sortCatalogRows(
            inKind.filter((c) => c.sector === businessSector),
            businessSector,
          )
        : [],
    [inKind, effectiveSectorMode, businessSector],
  );
  const groups = useMemo(
    () =>
      effectiveSectorMode === 'all'
        ? groupCatalogBySector(inKind, businessSector, AUDIT_SECTORS)
        : [],
    [inKind, effectiveSectorMode, businessSector],
  );

  return {
    catalogEmpty: catalog.length === 0,
    kind: effectiveKind,
    setKind,
    showKind,
    sectorMode: effectiveSectorMode,
    setSectorMode,
    showSector,
    sectorLabel: t[`audits_sector_${businessSector}` as 'audits_sector_food'],
    lang: effectiveLang,
    setLang,
    langs,
    turkishOnly,
    flat,
    groups,
    filtered: kind !== 'all' || sectorMode !== 'mine',
    reset: () => {
      setKind('all');
      setSectorMode('mine');
    },
  };
}

// ─── Araç çubuğu seçicileri ─────────────────────────────────────────────

/**
 * Liste sayfasının araç çubuğuna giden seçiciler. Gösterilecek seçici yoksa
 * `null` döner (katalog boş ya da her süzgeçte tek seçenek var).
 */
export function ReadyTemplatesFilters({
  filter,
  locale,
}: {
  filter: ReadyTemplatesFilter;
  locale: Locale;
}) {
  const isTr = locale === 'tr';
  if (filter.catalogEmpty) return null;
  const showLang = filter.lang !== null;
  if (!filter.showKind && !filter.showSector && !showLang) return null;

  // Mobilde: tek seçici tam genişlik, iki seçici yan yana, üçüncü seçici alt satırı
  // tam genişlik doldurur (yarım genişlikte yalnız kalan seçici kırık görünüyordu).
  const visible = [filter.showKind, filter.showSector, showLang].filter(Boolean).length;
  const cell = 'w-full min-w-0 sm:w-auto';
  const lastCell = visible === 3 ? `${cell} col-span-2 sm:col-span-1` : cell;
  return (
    <div
      className={`grid ${visible === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:items-center`}
    >
      {filter.showKind && (
        <PulseSelect
          ariaLabel={isTr ? 'Tür' : 'Type'}
          className={`${cell} sm:min-w-[150px]`}
          value={filter.kind}
          onChange={(v) => filter.setKind(v as KindFilter)}
          options={[
            { value: 'all', label: isTr ? 'Tüm türler' : 'All types' },
            { value: 'checklist', label: kindLabel('checklist', locale) },
            { value: 'quiz', label: kindLabel('quiz', locale) },
          ]}
        />
      )}
      {filter.showSector && (
        <PulseSelect
          ariaLabel={isTr ? 'Sektör' : 'Sector'}
          className={`${cell} sm:min-w-[170px]`}
          value={filter.sectorMode}
          onChange={(v) => filter.setSectorMode(v === 'all' ? 'all' : 'mine')}
          options={[
            { value: 'mine', label: isTr ? `Sektörünüz: ${filter.sectorLabel}` : `Your sector: ${filter.sectorLabel}` },
            { value: 'all', label: isTr ? 'Tüm sektörler' : 'All sectors' },
          ]}
        />
      )}
      {showLang && filter.lang && (
        <PulseSelect
          ariaLabel={isTr ? 'Dil' : 'Language'}
          className={`${lastCell} sm:min-w-[120px]`}
          value={filter.lang}
          onChange={filter.setLang}
          options={filter.langs.map((l) => ({
            value: l,
            label: l === 'tr' ? 'Türkçe' : l === 'en' ? 'English' : l,
          }))}
        />
      )}
    </div>
  );
}

// ─── Kartlar ────────────────────────────────────────────────────────────

export interface ReadyTemplatesTabProps {
  locale: Locale;
  filter: ReadyTemplatesFilter;
  /** Kaynak şablon id → etkin işletmede kullanılan (arşivlenmemiş) denetim sayısı. */
  inUse: Readonly<Record<string, number>>;
  canWrite: boolean;
  /** "Kullan" çalışıyorsa o şablonun id'si (hepsinin düğmesi kapanır). */
  usingId: string | null;
  onUse: (templateId: string) => void;
  /** "Kopyala ve düzenle" adresi. */
  copyEditHref: (templateId: string) => string;
  /** Görünür işletme yoksa (nadir) "Kullan" kapalı. */
  hasBusiness: boolean;
  /** İlk denetimden önce listenin sonunda duran "Boş başlayın" satırı. */
  blankHref?: string;
}

export default function ReadyTemplatesTab({
  locale,
  filter,
  inUse,
  canWrite,
  usingId,
  onUse,
  copyEditHref,
  hasBusiness,
  blankHref,
}: ReadyTemplatesTabProps) {
  const isTr = locale === 'tr';
  const t = getTranslations(locale);
  const [preview, setPreview] = useState<CatalogTemplateRow | null>(null);

  function item(c: CatalogTemplateRow) {
    const used = (inUse[c.id] ?? 0) > 0;
    const busyHere = usingId === c.id;
    return (
      <li key={c.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
        <button
          type="button"
          onClick={() => setPreview(c)}
          aria-label={isTr ? `Önizle: ${c.title}` : `Preview: ${c.title}`}
          className="group -my-0.5 min-h-11 min-w-0 flex-1 rounded-[12px] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pn-ink"
        >
          <span className="block text-[15px] font-medium leading-snug text-pn-ink underline-offset-4 group-hover:underline">{c.title}</span>
          <span className="mt-0.5 block text-[13px] leading-[1.5] text-pn-muted">
            {kindLabel(c.kind, locale)}, {itemsCount(c._count.questions, locale, c.kind)}
            {used && (isTr ? ', kullanılıyor' : ', in use')}
          </span>
        </button>
        {canWrite && (
          <button
            type="button"
            className="bz-btn bz-btn-sm min-h-11 shrink-0 sm:min-h-10"
            onClick={() => onUse(c.id)}
            disabled={!hasBusiness || usingId !== null}
            aria-busy={busyHere || undefined}
            aria-label={isTr ? `Kullan: ${c.title}` : `Use: ${c.title}`}
          >
            {busyHere && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {isTr ? 'Kullan' : 'Use'}
          </button>
        )}
      </li>
    );
  }

  const blank = blankHref && canWrite && (
    <li className="flex items-center gap-4 py-3 last:pb-0">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-snug text-pn-ink">{isTr ? 'Boş başlayın' : 'Start from blank'}</span>
        <span className="mt-0.5 block text-[13px] leading-[1.5] text-pn-muted">
          {isTr ? 'Kendi kontrol listenizi ya da testinizi yazın.' : 'Write your own checklist or test.'}
        </span>
      </span>
      <Link href={blankHref} className="bz-btn bz-btn-sm min-h-11 shrink-0 sm:min-h-10">
        {isTr ? 'Başla' : 'Start'}
      </Link>
    </li>
  );

  if (filter.catalogEmpty) {
    return (
      <EmptyState
        title={isTr ? 'Henüz hazır şablon yok' : 'No ready-made templates yet'}
        body={
          canWrite
            ? isTr
              ? 'Hazır şablonlar eklendiğinde burada görünür. Şimdilik "Yeni denetim" ile kendi listenizi oluşturabilirsiniz.'
              : 'Ready-made templates appear here once they are added. For now, create your own with "New audit".'
            : isTr
              ? 'Hazır şablonlar eklendiğinde burada görünür.'
              : 'Ready-made templates appear here once they are added.'
        }
      />
    );
  }

  const empty = filter.flat.length === 0 && filter.groups.length === 0;

  const groups =
    filter.sectorMode === 'mine'
      ? [{ key: 'mine', title: blankHref ? forSector(filter.sectorLabel, isTr) : filter.sectorLabel, rows: filter.flat }]
      : filter.groups.map((g) => ({ key: g.sector as string, title: t[`audits_sector_${g.sector}` as 'audits_sector_food'], rows: g.rows }));

  return (
    <div className="space-y-3">
      {filter.turkishOnly && locale === 'en' && (
        <p className="text-[13px] text-pn-muted">Ready-made templates are currently Turkish only.</p>
      )}

      {empty ? (
        <EmptyState
          title={isTr ? 'Bu seçimle hazır liste yok' : 'No ready list for this selection'}
          action={
            filter.filtered ? (
              <button type="button" className="bz-btn" onClick={filter.reset}>
                {isTr ? 'Filtreleri temizle' : 'Clear filters'}
              </button>
            ) : undefined
          }
        />
      ) : (
        groups.map((g, i) => (
          <section key={g.key} aria-labelledby={`audit-ready-g-${g.key}`} className="bz-card p-5 sm:p-6">
            <header className="pn-card-head">
              <h2 id={`audit-ready-g-${g.key}`} className="pn-card-title [text-wrap:balance]">
                {g.title}
              </h2>
              {blankHref && i === 0 && filter.showSector && (
                <button
                  type="button"
                  onClick={() => filter.setSectorMode(filter.sectorMode === 'mine' ? 'all' : 'mine')}
                  className="-my-2 min-h-11 shrink-0 text-[14px] text-pn-ink underline underline-offset-4"
                >
                  {filter.sectorMode === 'mine' ? (isTr ? 'Bütün sektörler' : 'All sectors') : isTr ? 'Yalnız sektörünüz' : 'Only your sector'}
                </button>
              )}
            </header>
            <ul className="pn-list">
              {g.rows.map(item)}
              {i === groups.length - 1 && blank}
            </ul>
          </section>
        ))
      )}

      {preview && (
        <TemplatePreviewModal
          locale={locale}
          template={preview}
          canWrite={canWrite && hasBusiness}
          busy={usingId === preview.id}
          copyEditHref={copyEditHref(preview.id)}
          onUse={() => onUse(preview.id)}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

function forSector(sector: string, isTr: boolean): string {
  return isTr ? `${sector} için hazır listeler` : `Ready lists for ${sector}`;
}
