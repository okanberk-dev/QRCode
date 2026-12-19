import type { ComponentType } from 'react';
import type { ResolvedMenuDesign } from '@/lib/menu-design';
import type { MenuCategoryView, MenuItemView, RestaurantView } from '../PublicMenuView';
import type { MenuCopy, MenuLocale } from '../menu-labels';

/** Everything a design's parts need; built once per render by PublicMenuView. */
export interface MenuRenderContext {
  d: ResolvedMenuDesign;
  restaurant: RestaurantView;
  locale: MenuLocale;
  priceLocale: string;
  copy: MenuCopy;
  /** Studio / admin preview (analytics off): never touches the page URL. */
  preview: boolean;
  setProductRef: (productId: string, el: HTMLElement | null) => void;
  onProductClick: (item: MenuItemView, categoryId: string | null) => void;
  onCategoryClick: (categoryId: string) => void;
}

/** A visible category with its available items, already sorted. */
export interface MenuSectionData {
  category: MenuCategoryView;
  items: MenuItemView[];
  index: number;
}

/**
 * What every design renders. The DOM contract the Studio and analytics rely
 * on is the same for all of them:
 *  - each category is `section#cat-<id>[data-cat-id]` (tabIndex -1, scroll
 *    margin under the sticky nav), nav links are `a[href="#cat-<id>"][data-nav-id]`;
 *  - each item is `article[data-pid]` passed to `setProductRef`, with one
 *    `button` inside (focus returns to it) and a click calling `onProductClick`;
 *  - allergens are on every item, never truncated away; "Powered by Buaze"
 *    is in the footer.
 * Container queries only (`@…/menu:`), never viewport breakpoints.
 */
export interface MenuDocumentProps {
  ctx: MenuRenderContext;
  sections: MenuSectionData[];
  activeId: string | null;
  onNavSelect: (id: string) => void;
}

export interface MenuSplashProps {
  ctx: MenuRenderContext;
  onDone: () => void;
}

export interface MenuSheetProps {
  item: MenuItemView;
  ctx: MenuRenderContext;
  onClose: () => void;
}

/** Static mini menu for the Studio gallery (no hooks into analytics, no links). */
export interface MenuThumbProps {
  d: ResolvedMenuDesign;
  name: string;
  locale: MenuLocale;
}

export interface MenuRenderer {
  Document: ComponentType<MenuDocumentProps>;
  Splash: ComponentType<MenuSplashProps>;
  Sheet: ComponentType<MenuSheetProps>;
  Thumb: ComponentType<MenuThumbProps>;
}
