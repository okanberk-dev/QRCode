// HTML string builders for Pulse mail templates.
// Email clients differ wildly on CSS support; everything here is inline
// styles + table primitives + a small <style> block in layout.ts that
// handles mobile breakpoints. No flex/grid where it can be avoided.

import { PULSE, FONTS, INSTAGRAM_URL, mailAssetUrl } from './tokens';
import { COMPANY_ENTITY } from '../legal/company-entity';
import { escapeHtml } from './escape';

export function renderLogo(opts: { size?: number; dark?: boolean; accent?: string } = {}): string {
  const size = opts.size ?? 22;
  const dark = !!opts.dark;
  const fg = dark ? PULSE.pure : PULSE.graphite;
  const markSize = Math.round(size * 1.4);
  // PNG, not inline <svg>: Gmail + Outlook strip <svg>, which left the mark
  // as an empty gap next to the wordmark. `accent` is baked into the PNG
  // (lime spark) — the option is kept only so old callers still compile.
  const mark = mailAssetUrl(dark ? 'buaze-mark-light.png' : 'buaze-mark-dark.png');
  return `
    <span style="display:inline-block;line-height:1;vertical-align:middle;white-space:nowrap;">
      <img src="${mark}" width="${markSize}" height="${markSize}" alt="" style="display:inline-block;vertical-align:middle;border:0;outline:none;width:${markSize}px;height:${markSize}px;">
      <span style="font-family:${FONTS.heading};font-weight:600;font-size:${size}px;color:${fg};letter-spacing:-0.03em;line-height:1;margin-left:6px;vertical-align:middle;">buaze</span>
    </span>
  `;
}

export function renderEcgDivider(opts: { color?: string; height?: number } = {}): string {
  const color = opts.color ?? PULSE.lime;
  // `height` is kept for old callers; the PNG keeps its own 600:28 aspect ratio.
  void opts.height;
  // PNG (not inline <svg> — stripped by Gmail/Outlook). Two baked colours:
  // lime (default) and graphite. The 600:28 aspect ratio is preserved; the
  // wrapper clamps the rendered height so the line stays slim on wide shells.
  const asset = color === PULSE.graphite ? 'buaze-ecg-graphite.png' : 'buaze-ecg-lime.png';
  return `
    <img src="${mailAssetUrl(asset)}" width="600" height="28" alt="" class="bz-fluid" style="display:block;width:100%;max-width:100%;height:auto;border:0;outline:none;">
  `;
}

export function renderEyebrow(text: string, color: string = PULSE.n500): string {
  // Minimal look (2026-12): a small grey label in sentence case. No
  // uppercase + wide tracking — the copy is authored in sentence case.
  return `<div style="font-family:${FONTS.label};font-size:13px;letter-spacing:0;line-height:1.5;color:${color};font-weight:500;">${text}</div>`;
}

export function renderButton(opts: { href: string; label: string; variant?: 'dark' | 'lime'; size?: 'md' | 'lg' }): string {
  const { href, label } = opts;
  const variant = opts.variant ?? 'dark';
  const size = opts.size ?? 'md';
  const padding = size === 'lg' ? '15px 30px' : '13px 26px';
  const fontSize = size === 'lg' ? 15 : 14;
  const bg = variant === 'lime' ? PULSE.lime : PULSE.graphite;
  const fg = variant === 'lime' ? PULSE.graphite : PULSE.pure;
  return `<a href="${href}" class="bz-btn" style="display:inline-block;background:${bg};color:${fg};padding:${padding};border-radius:999px;font-family:${FONTS.body};font-weight:600;font-size:${fontSize}px;letter-spacing:0;text-decoration:none;line-height:1.2;mso-padding-alt:0;">${label}</a>`;
}

export function renderHeader(opts: { eyebrow?: string; dark?: boolean } = {}): string {
  // Minimal look (2026-12): the logo alone on white, no rule under it. The
  // eyebrow and dark options are accepted for old callers and ignored: every
  // mail already names its topic in its own first line, and a dark band
  // above a white card read as two designs.
  void opts;
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background:${PULSE.pure};">
      <tr>
        <td class="bz-hdr-only" style="padding:36px 40px 0;" align="left" valign="middle">${renderLogo({ size: 18 })}</td>
      </tr>
    </table>
  `;
}

export interface FooterParams {
  unsubscribeUrl?: string;
  unsubText?: string;
  locale?: 'tr' | 'en';
}

export function renderFooter(params: FooterParams = {}): string {
  const isTr = params.locale !== 'en';
  const unsubText = params.unsubText ?? (isTr ? 'Bu e-postaları almak istemiyorsanız' : 'If you no longer want these emails,');
  const unsubLink = isTr ? 'abonelikten çıkın' : 'unsubscribe';
  // Sender identity (2026-11): Buaze is a brand of NextGen Yazılım Ltd. Şti.
  // 6563 sayılı Kanun requires commercial e-mails to identify the service
  // provider (trade name, address, MERSİS), so every mail carries this line.
  const identityLine = escapeHtml(
    isTr
      ? `Buaze, ${COMPANY_ENTITY.legalName} markasıdır. ${COMPANY_ENTITY.addressLine} · MERSİS ${COMPANY_ENTITY.mersisNo}`
      : `Buaze is a brand of ${COMPANY_ENTITY.legalName}. ${COMPANY_ENTITY.addressLine} · MERSIS ${COMPANY_ENTITY.mersisNo}`,
  );
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.buaze.com';
  // §38.197 — /help is the help index (there is no /help/page route).
  const helpHref = `${appUrl}/${isTr ? 'tr' : 'en'}/help`;
  const privacyHref = isTr ? `${appUrl}/tr/gizlilik` : `${appUrl}/en/privacy`;
  const link = (href: string, label: string) =>
    `<a href="${href}" style="color:${PULSE.n600};text-decoration:none;">${label}</a>`;
  const dot = `<span style="color:${PULSE.n300};padding:0 6px;">·</span>`;
  const unsubBlock = params.unsubscribeUrl
    ? `<p style="margin:10px 0 0;">${unsubText} <a href="${params.unsubscribeUrl}" style="color:${PULSE.n600};text-decoration:underline;">${unsubLink}</a>.</p>`
    : '';

  // Minimal look (2026-12): the footer sits OUTSIDE the white card as small,
  // centred grey text — links, unsubscribe, the legal sender line. No logo,
  // ECG line, social pill or tagline: the card above already carries the brand.
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;">
      <tr>
        <td class="bz-ftr" align="center" style="padding:24px 32px 8px;font-family:${FONTS.body};font-size:12px;line-height:1.6;color:${PULSE.n500};text-align:center;">
          <p style="margin:0;">${link(appUrl, 'buaze.com')}${dot}${link(helpHref, isTr ? 'Yardım' : 'Help')}${dot}${link(privacyHref, isTr ? 'Gizlilik' : 'Privacy')}${dot}${link(INSTAGRAM_URL, 'Instagram')}</p>
          ${unsubBlock}
          <p style="margin:10px 0 0;color:${PULSE.n400};">${identityLine}</p>
          <p style="margin:6px 0 0;color:${PULSE.n400};">© ${new Date().getFullYear()} Buaze</p>
        </td>
      </tr>
    </table>
  `;
}

export interface StatCell {
  label: string;
  value: string;
  delta?: string;
}

export function renderH1(text: string, opts: { color?: string; size?: number } = {}): string {
  const size = opts.size ?? 30;
  const color = opts.color ?? PULSE.graphite;
  // Responsive class by size so mobile CSS only ever steps a heading DOWN:
  // display (>=44) → 30px, hero (>=30) → 26px, smaller headings keep their size.
  const cls = size >= 44 ? ' class="bz-h1-lg"' : size >= 30 ? ' class="bz-h1"' : '';
  return `<h1${cls} style="font-family:${FONTS.heading};font-size:${size}px;font-weight:600;letter-spacing:-0.025em;line-height:1.18;color:${color};margin:0;">${text}</h1>`;
}

export function renderH2(text: string, opts: { color?: string } = {}): string {
  const color = opts.color ?? PULSE.graphite;
  return `<h2 class="bz-h2" style="font-family:${FONTS.heading};font-size:22px;font-weight:600;letter-spacing:-0.015em;line-height:1.25;color:${color};margin:0;">${text}</h2>`;
}

export function renderP(text: string, opts: { color?: string; size?: number } = {}): string {
  const size = opts.size ?? 15;
  const color = opts.color ?? PULSE.n600;
  return `<p style="font-family:${FONTS.body};font-size:${size}px;line-height:1.7;color:${color};margin:0;letter-spacing:0;">${text}</p>`;
}

export function spacer(height: number): string {
  return `<div style="height:${height}px;line-height:${height}px;font-size:1px;">&nbsp;</div>`;
}

// ─── Pixel-perfect helpers (Phase 16.1) ─────────────────────────────────
//
// Each helper renders a self-contained HTML chunk that survives Outlook + Gmail
// + iOS Mail. Where mainstream CSS is unsupported (absolute positioning,
// flex-grid) we fall back to <table>-based layouts plus a small @media query
// in layout.ts for the mobile collapse.

export interface BadgeOpts {
  text: string;
  variant?: 'lime-on-dark' | 'dark-on-lime' | 'soft';
  /** Inline = renders as a normal block. Absolute-tr = anchored top-right of
   *  its parent (used for "ÖNERİLEN" plan badge). MSO conditional with
   *  `<v:rect>` provides a comparable shape on Outlook 2007+. */
  position?: 'inline' | 'absolute-tr';
}

export function renderBadge(opts: BadgeOpts): string {
  const { text } = opts;
  const variant = opts.variant ?? 'dark-on-lime';
  const position = opts.position ?? 'inline';

  const colors = variant === 'lime-on-dark'
    ? { bg: PULSE.graphite, fg: PULSE.lime }
    : variant === 'soft'
      ? { bg: PULSE.limeSoft, fg: PULSE.graphite }
      : { bg: PULSE.graphite, fg: PULSE.lime };

  const inner = `<span style="display:inline-block;font-family:${FONTS.label};font-size:11px;letter-spacing:0;background:${colors.bg};color:${colors.fg};padding:4px 10px;border-radius:999px;font-weight:600;line-height:1.3;">${text}</span>`;

  if (position === 'inline') return inner;

  // Absolute-tr — Outlook (mso) gets a VML rect; everyone else gets the inline span
  // wrapped in a positioned div. On mobile the @media rule in layout.ts unsticks it.
  return `<!--[if mso]>
<div style="mso-margin-top-alt:-12px;text-align:right;">${inner}</div>
<![endif]-->
<!--[if !mso]><!-->
<div class="badge-absolute" style="position:absolute;top:-10px;right:18px;z-index:2;">${inner}</div>
<!--<![endif]-->`;
}

export interface StatusPillOpts {
  text: string;
  dotColor?: string;
  textColor?: string;
  bgColor?: string;
}

export function renderStatusPill(opts: StatusPillOpts): string {
  const dotColor = opts.dotColor ?? PULSE.success;
  const textColor = opts.textColor ?? PULSE.success;
  const bg = opts.bgColor ?? 'transparent';
  // inline-block + vertical-align (NOT inline-flex): Outlook and older Gmail
  // ignore flexbox, which collapsed the dot on top of the label.
  return `<span style="display:inline-block;font-family:${FONTS.label};font-size:11px;font-weight:500;line-height:1.4;color:${textColor};background:${bg};padding:${bg !== 'transparent' ? '4px 10px' : '0'};border-radius:999px;"><span style="display:inline-block;width:6px;height:6px;background:${dotColor};border-radius:50%;vertical-align:middle;margin-right:6px;"></span><span style="vertical-align:middle;">${opts.text}</span></span>`;
}

export interface TwoColCardsParams {
  left: string;
  right: string;
  gap?: number;
}

export function renderTwoColCards(params: TwoColCardsParams): string {
  const gap = params.gap ?? 12;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="stack-row">
    <tr>
      <td class="stack-col col-half" valign="top" style="width:50%;padding-right:${gap / 2}px;">${params.left}</td>
      <td class="stack-col col-half" valign="top" style="width:50%;padding-left:${gap / 2}px;">${params.right}</td>
    </tr>
  </table>`;
}

export interface AvatarCircleOpts {
  initials: string;
  bg?: string;
  fg?: string;
  size?: number;
}

export function renderAvatarCircle(opts: AvatarCircleOpts): string {
  const size = opts.size ?? 36;
  const bg = opts.bg ?? PULSE.limeSoft;
  const fg = opts.fg ?? PULSE.graphite;
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${bg};display:inline-block;text-align:center;line-height:${size}px;font-family:${FONTS.heading};font-weight:500;font-size:${Math.round(size * 0.4)}px;color:${fg};">${escapeHtmlInline((Array.from(String(opts.initials ?? '').trim())[0] ?? '').toUpperCase())}</div>`;
}

export interface QuoteCardOpts {
  stars: number;
  name: string;
  platform?: string;
  text: string;
  warn?: boolean;
}

export function renderQuoteCard(opts: QuoteCardOpts): string {
  const avatarBg = opts.warn ? '#FEF3C7' : PULSE.limeSoft;
  const starColor = opts.warn ? PULSE.warning : PULSE.graphite;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td valign="top" style="width:48px;padding:16px 0;">
        ${renderAvatarCircle({ initials: opts.name, bg: avatarBg, size: 36 })}
      </td>
      <td valign="top" style="padding:16px 0 16px 16px;border-bottom:1px solid ${PULSE.n200};">
        <div style="margin-bottom:4px;">
          <span style="color:${starColor};font-size:13px;letter-spacing:0.05em;white-space:nowrap;">${'★'.repeat(opts.stars)}<span style="color:${PULSE.n300};">${'★'.repeat(5 - opts.stars)}</span></span>
          <span style="font-family:${FONTS.body};font-size:12px;color:${PULSE.n500};margin-left:10px;">${escapeHtmlInline(opts.name)}${opts.platform ? ` · ${escapeHtmlInline(opts.platform)}` : ''}</span>
        </div>
        <div style="font-family:${FONTS.body};font-size:13px;color:${PULSE.n700};line-height:1.55;">"${escapeHtmlInline(opts.text)}"</div>
      </td>
    </tr>
  </table>`;
}

export interface TimelineItem {
  label: string;
  body: string;
  status?: 'done' | 'current' | 'pending';
}

// Local re-export of escape helper to avoid a `./escape` round-trip on every
// call from rendering helpers in this file.
function escapeHtmlInline(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
