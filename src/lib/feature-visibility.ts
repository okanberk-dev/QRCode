/**
 * Which secondary tools appear in the owner menu (CLAUDE.md §57).
 *
 * Live usage on 2026-11-25: surveys — 4 surveys, 4 responses ever, none in
 * the last 6 months; audits — 2 completed audits ever. Both stay fully
 * working (pages, links, public forms, data).
 *
 * - Audits show only to workspaces that already use them.
 * - Surveys are a paid module (bought one by one on Genel, included in
 *   Franchise, on during the trial), so they also show when any business in
 *   scope has the surveys module on (`Restaurant.surveysEnabled`); a Genel
 *   workspace without it finds the module and its price on the Modüller page.
 * - The operator can override either: `FEATURE_SURVEYS=on|off`,
 *   `FEATURE_AUDITS=on|off`. Nothing is deleted; `off` hides them even from
 *   workspaces with data.
 */
export interface ToolUsage {
  surveys: number;
  audits: number;
  /** Any business in scope has the surveys module on. */
  surveysEnabled?: boolean;
}

export interface ToolVisibility {
  surveys: boolean;
  audits: boolean;
}

type Mode = 'on' | 'off' | 'auto';

function mode(raw: string | undefined): Mode {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'on' || v === '1' || v === 'true') return 'on';
  if (v === 'off' || v === '0' || v === 'false') return 'off';
  return 'auto';
}

export function toolVisibility(usage: ToolUsage, env: Record<string, string | undefined> = process.env): ToolVisibility {
  const decide = (m: Mode, auto: boolean) => (m === 'on' ? true : m === 'off' ? false : auto);
  return {
    surveys: decide(mode(env.FEATURE_SURVEYS), usage.surveys > 0 || usage.surveysEnabled === true),
    audits: decide(mode(env.FEATURE_AUDITS), usage.audits > 0),
  };
}
