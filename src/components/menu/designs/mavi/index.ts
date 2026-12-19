import type { MenuRenderer } from '../../shared/types';
import MaviDocument from './MaviDocument';
import MaviSheet from './MaviSheet';
import MaviSplash from './MaviSplash';
import MaviThumb from './MaviThumb';

export const MAVI_RENDERER: MenuRenderer = {
  Document: MaviDocument,
  Splash: MaviSplash,
  Sheet: MaviSheet,
  Thumb: MaviThumb,
};
