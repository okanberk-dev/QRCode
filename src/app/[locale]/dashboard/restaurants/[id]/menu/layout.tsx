import type { ReactNode } from 'react';
import { panelTitle } from '@/lib/panel-title';

// The page itself runs in the browser and cannot carry the tab's title.
export const generateMetadata = panelTitle('Menü', 'Menu');

export default function MenuLayout({ children }: { children: ReactNode }) {
  return children;
}
