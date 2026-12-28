import type { ReactNode } from 'react';
import { panelTitle } from '@/lib/panel-title';

// The page itself runs in the browser and cannot carry the tab's title.
export const generateMetadata = panelTitle('Yorumlar', 'Reviews');

export default function FeedbacksLayout({ children }: { children: ReactNode }) {
  return children;
}
