// Contract every public menu design fulfils (pure data + a token function).
//
// A design is two halves:
//  - here (src/lib/menu-designs/<id>.ts): labels, the owner options it offers
//    and `tokens()` — accent + options → colour roles and CSS custom
//    properties. Pure, client-safe, no React.
//  - src/components/menu/designs/<id>/: the renderer (document, splash,
//    product sheet), registered in src/components/menu/designs/index.ts.
//
// Adding a design: one file here, one folder there, its id in
// MENU_DESIGN_IDS (src/lib/menu-design.ts) and one line in each registry.

export interface MenuText {
  tr: string;
  en: string;
}

export interface MenuOptionValue {
  id: string;
  label: MenuText;
}

/** One owner choice a design offers (rendered as a radio group in the Studio). */
export interface MenuOptionDef {
  key: string;
  label: MenuText;
  hint?: MenuText;
  values: readonly MenuOptionValue[];
  default: string;
  /** Only meaningful when the menu has a logo / a cover (the Studio says so). */
  needs?: 'logo' | 'cover';
}

/** Every custom property a design may write on the menu root. */
export type MenuStyleVar = `--m-${string}` | '--font-heading' | '--font-menu-heading';

export interface MenuDesignTokens {
  scheme: 'light' | 'dark';
  /** `<meta name="theme-color">` for the page. */
  themeColor: string;
  /** True when the owner's colour was changed somewhere to stay readable (Studio note). */
  accentAdjusted: boolean;
  /** The colour actually used for text on the page (Studio note swatch). */
  accentText: string;
  vars: Partial<Record<MenuStyleVar, string>>;
}

export interface MenuDesignDef {
  id: string;
  label: MenuText;
  /** Two or three words: who it suits. */
  vibe: MenuText;
  /** One sentence for the Studio gallery. */
  summary: MenuText;
  /** Used when the owner has not picked a colour. */
  defaultAccent: string;
  options: readonly MenuOptionDef[];
  tokens(input: { accent: string; options: Readonly<Record<string, string>> }): MenuDesignTokens;
}
