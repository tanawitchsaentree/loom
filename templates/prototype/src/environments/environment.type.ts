// Shared shape for environment.ts (dev) and environment.prod.ts (the deployed link).
// devBanner: 'full' shows the DEV banner (ticket picker, Apply, persona, theme); 'off' hides it.
// The team reviews on the deployed link, so keep it 'full' there unless you have another way to
// switch persona and apply ACs (see CLAUDE.md RULE 1).
export type DevBannerMode = 'full' | 'off';

export interface Environment {
  buildTag: 'dev' | 'stable';
  devBannerMode: DevBannerMode;
}
