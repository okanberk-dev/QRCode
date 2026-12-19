'use client';

import type { MenuItemView } from '../../PublicMenuView';
import type { MenuRenderContext, MenuSectionData } from '../../shared/types';
import { MaviItemName, MaviMeta, MaviPhoto, priceText } from './MaviBits';

/** "Otomatik": a category whose items mostly have a photo becomes cards. */
export function sectionLayout(mode: string, items: readonly MenuItemView[]): 'list' | 'cards' {
  if (mode === 'list' || mode === 'cards') return mode;
  const withPhoto = items.filter((i) => Boolean(i.imageUrl)).length;
  return withPhoto > 0 && withPhoto * 2 >= items.length ? 'cards' : 'list';
}

const ARTICLE =
  'relative cursor-pointer outline-offset-4 has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-solid has-[button:focus-visible]:outline-(--m-focus)';

function ListRow({ ctx, item, categoryId, eager }: { ctx: MenuRenderContext; item: MenuItemView; categoryId: string; eager: boolean }) {
  const { d, copy, locale, priceLocale } = ctx;
  const price = priceText(item, priceLocale);
  return (
    <li className="mv-row">
      <article
        ref={(el) => ctx.setProductRef(item.id, el)}
        data-pid={item.id}
        onClick={() => ctx.onProductClick(item, categoryId)}
        className={`${ARTICLE} grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-5 py-3.5 ${item.isOutOfStock ? 'opacity-60' : ''}`}
      >
        <div className="flex min-w-0 items-start gap-3">
          {item.imageUrl && (
            <MaviPhoto
              src={item.imageUrl}
              tone={d.options.photos}
              eager={eager}
              soldOut={item.isOutOfStock}
              className="relative mt-0.5 size-12 shrink-0 rounded-[8px] @3xl/menu:size-14"
            />
          )}
          <div className="min-w-0">
            <MaviItemName item={item} copy={copy} priceLabel={price} />
            {item.description && (
              <p className="mt-1 text-[13px] leading-[19px] text-(--m-muted) [overflow-wrap:anywhere]">{item.description}</p>
            )}
            <MaviMeta item={item} locale={locale} copy={copy} tone="paper" className="mt-2" />
          </div>
        </div>
        <p className={`mv-price pt-px text-[14px] leading-[18px] ${item.isOutOfStock ? 'text-(--m-muted) line-through' : ''}`}>{price}</p>
      </article>
    </li>
  );
}

function Card({ ctx, item, categoryId, eager }: { ctx: MenuRenderContext; item: MenuItemView; categoryId: string; eager: boolean }) {
  const { d, copy, locale, priceLocale } = ctx;
  const price = priceText(item, priceLocale);
  return (
    <li className="w-[min(70cqi,300px)] shrink-0 snap-start @3xl/menu:w-[292px]">
      <article
        ref={(el) => ctx.setProductRef(item.id, el)}
        data-pid={item.id}
        onClick={() => ctx.onProductClick(item, categoryId)}
        className={`${ARTICLE} mv-card flex aspect-square flex-col overflow-hidden rounded-[12px] bg-(--m-fill) p-3.5 text-(--m-on-fill) ${item.isOutOfStock ? 'opacity-70' : ''}`}
      >
        <div className="flex items-start justify-between gap-3">
          <MaviItemName item={item} copy={copy} priceLabel={price} className="pt-1" />
          <p className={`mv-card-price shrink-0 ${item.isOutOfStock ? 'line-through decoration-1' : ''}`}>{price}</p>
        </div>
        <MaviMeta item={item} locale={locale} copy={copy} tone="fill" className="mt-2.5" />
        {item.imageUrl ? (
          <div className="relative -mx-3.5 -mb-3.5 mt-3 min-h-[96px] flex-1">
            <MaviPhoto
              src={item.imageUrl}
              tone={d.options.photos}
              eager={eager}
              soldOut={item.isOutOfStock}
              className="absolute inset-0"
            />
          </div>
        ) : item.description ? (
          <p className="mt-auto line-clamp-4 pt-3 text-[13px] leading-[19px] text-(--m-on-fill-muted)">{item.description}</p>
        ) : null}
      </article>
    </li>
  );
}

/** One category: lower-case title, then a wine-list style list or a row of colour cards. */
export default function MaviSection({ ctx, section }: { ctx: MenuRenderContext; section: MenuSectionData }) {
  const { category, items, index } = section;
  const layout = sectionLayout(ctx.d.options.items, items);
  const titleId = `cat-title-${category.id}`;
  const eagerCount = index === 0 ? 2 : 0;

  return (
    <section
      id={`cat-${category.id}`}
      data-cat-id={category.id}
      aria-labelledby={titleId}
      tabIndex={-1}
      className="scroll-mt-[calc(var(--m-nav-h)+16px)] outline-none"
    >
      <div className="px-5 @3xl/menu:px-8">
        <h2 id={titleId} className="mv-title mv-case text-(--m-ink)">{category.name}</h2>
        {category.description && (
          <p className="mt-3 max-w-[56ch] text-[14px] leading-[21px] text-(--m-muted)">{category.description}</p>
        )}
      </div>
      {layout === 'cards' ? (
        <ul className="no-scrollbar mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1 @3xl/menu:scroll-px-8 @3xl/menu:px-8">
          {items.map((item, i) => (
            <Card key={item.id} ctx={ctx} item={item} categoryId={category.id} eager={i < eagerCount} />
          ))}
        </ul>
      ) : (
        <ul className="mv-list mt-4 max-w-[820px] px-5 @3xl/menu:px-8">
          {items.map((item, i) => (
            <ListRow key={item.id} ctx={ctx} item={item} categoryId={category.id} eager={i < eagerCount} />
          ))}
        </ul>
      )}
    </section>
  );
}
