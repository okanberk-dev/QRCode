// Renderer registry: one entry per id in MENU_DESIGN_IDS (src/lib/menu-design.ts).
// A new design adds its folder next to mavi/ and one line here; the
// TypeScript Record type fails the build if an id has no renderer.

import type { MenuDesignId } from '@/lib/menu-design';
import type { MenuRenderer } from '../shared/types';
import { MAVI_RENDERER } from './mavi';

export const MENU_RENDERERS: Record<MenuDesignId, MenuRenderer> = {
  mavi: MAVI_RENDERER,
};
