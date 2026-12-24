import type { ComponentType } from 'react';
import type { BlogFigureKey } from '@/lib/blog-figures';
import { FigureFrame } from './FigureFrame';
import { SCENE_COPY, type SceneLang } from './scene-copy';
import {
  AuditScene,
  AnalyticsScene,
  BranchReportScene,
  GoogleProfileScene,
  LoyaltyScene,
  MenuAnalyticsScene,
  PhoneAlertScene,
  PlatformLinksScene,
  QrFlowScene,
  QrMenuScene,
  QrReportScene,
  RecommendScoreScene,
  ReplyInboxScene,
  StaffHoursScene,
  StaffPanelScene,
  SurveyScene,
  type SceneSample,
} from './scenes';
import './scenes.css';

/**
 * A code-built, looping copy of a Buaze screen (styles in scenes.css).
 *
 * - Blog: pass `number` → a numbered figure with its caption under it.
 * - Marketing pages: leave `number` out → the bare scene; the page prints
 *   the same text (SCENE_COPY) next to it.
 *
 * `sample` swaps the sample business (café, hotel, clinic, salon, store) in
 * the scenes that show one.
 */
type SceneComponent = ComponentType<{ tr: boolean; sample?: SceneSample }>;

const SCENES: Record<BlogFigureKey, { stage: string; Scene: SceneComponent }> = {
  'qr-flow': { stage: 'bf-qf', Scene: QrFlowScene },
  'reply-inbox': { stage: 'bf-ri', Scene: ReplyInboxScene },
  'google-profile': { stage: 'bf-gp', Scene: GoogleProfileScene },
  'platform-links': { stage: 'bf-pl', Scene: PlatformLinksScene },
  'loyalty-card': { stage: 'bf-lc', Scene: LoyaltyScene },
  'qr-menu': { stage: 'bf-qm', Scene: QrMenuScene },
  'menu-analytics': { stage: 'bf-ma', Scene: MenuAnalyticsScene },
  survey: { stage: 'bf-sv', Scene: SurveyScene },
  'recommend-score': { stage: 'bf-rs', Scene: RecommendScoreScene },
  audit: { stage: 'bf-au', Scene: AuditScene },
  'rating-analytics': { stage: 'bf-an', Scene: AnalyticsScene },
  'branch-report': { stage: 'bf-br', Scene: BranchReportScene },
  'qr-report': { stage: 'bf-qr', Scene: QrReportScene },
  'phone-alert': { stage: 'bf-pa', Scene: PhoneAlertScene },
  'staff-hours': { stage: 'bf-sh', Scene: StaffHoursScene },
  'staff-panel': { stage: 'bf-sp', Scene: StaffPanelScene },
};

export function ProductScene({
  figure,
  lang,
  number,
  sample,
}: {
  figure: BlogFigureKey;
  lang: SceneLang;
  number?: number;
  sample?: SceneSample;
}) {
  const { stage, Scene } = SCENES[figure];
  const text = SCENE_COPY[figure][lang];
  return (
    <FigureFrame
      stageClass={stage}
      lang={lang}
      number={number}
      caption={
        number === undefined ? null : (
          <>
            <strong>{text.title}.</strong> {text.body}
          </>
        )
      }
    >
      <Scene tr={lang === 'tr'} sample={sample} />
    </FigureFrame>
  );
}

export type { SceneSample };
