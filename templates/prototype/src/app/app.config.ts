import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideAppInitializer,
  importProvidersFrom,
  inject,
  computed,
  LOCALE_ID
} from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withRouterConfig,
  withViewTransitions
} from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import { NxExpertModule } from '@allianz/ng-aquila/config';
import { ALLIANZ_ONE } from '@allianz/ng-aquila/config/allianz-one/token';
import { NX_ICON_INITIALIZER, NxIconRegistry } from '@allianz/ng-aquila/icon';
import { NX_DATE_FORMATS, NxDateFormats } from '@allianz/ng-aquila/datefield';
import { NX_MODAL_DEFAULT_OPTIONS, NxModalConfig } from '@allianz/ng-aquila/modal';
import { NxIsoDateModule } from '@allianz/ng-aquila/iso-date-adapter';
import { provideAllianzIcons } from '@allianz/ngx-brand-kit/icon';
import { DomSanitizer } from '@angular/platform-browser';

import { routes } from './app.routes';
import { ThemeService, isA1 } from './core/services/theme.service';
import { TicketService } from './core/services/ticket.service';

// Manual SVG fallbacks ONLY for icons NOT in the Allianz icon font.
// Everything that exists in @allianz/ngx-brand-kit (info-circle-o, speech-bubble-o,
// bolt-o, clock-o, paperclip, launch, ellipsis-v, search, bell-o, product-*, …)
// must NOT be redefined here, or the manual SVG overrides the proper font glyph
// — that's how outline icons started rendering as filled FontAwesome shapes.
// App-wide date format: DD-MM-YYYY everywhere (dayjs tokens, consumed by the
// NxIsoDateAdapter). Overrides NxIsoDateModule's locale-default 'L' (which
// resolved to US MM/DD/YYYY). Single source of truth for every nxDatefield.
const APP_DATE_FORMATS: NxDateFormats = {
  parse: { dateInput: 'DD-MM-YYYY' },
  display: {
    dateInput: 'DD-MM-YYYY',
    monthYearLabel: 'MMM YYYY',
    dateA11yLabel: 'DD MMMM YYYY',
    monthYearA11yLabel: 'MMMM YYYY'
  }
};

const SVG_ICONS: Record<string, string> = {
  'grid': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><path fill="currentColor" d="M0 72C0 49.9 17.9 32 40 32h48c22.1 0 40 17.9 40 40v48c0 22.1-17.9 40-40 40H40C17.9 160 0 142.1 0 120V72zM0 232c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40v48c0 22.1-17.9 40-40 40H40c-22.1 0-40-17.9-40-40V232zm128 160v48c0 22.1-17.9 40-40 40H40c-22.1 0-40-17.9-40-40V392c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40zM160 72c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40v48c0 22.1-17.9 40-40 40h-48c-22.1 0-40-17.9-40-40V72zm128 160v48c0 22.1-17.9 40-40 40h-48c-22.1 0-40-17.9-40-40V232c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40zM160 392c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40v48c0 22.1-17.9 40-40 40h-48c-22.1 0-40-17.9-40-40V392zm160-320c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40v48c0 22.1-17.9 40-40 40h-48c-22.1 0-40-17.9-40-40V72zm128 160v48c0 22.1-17.9 40-40 40h-48c-22.1 0-40-17.9-40-40V232c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40zM320 392c0-22.1 17.9-40 40-40h48c22.1 0 40 17.9 40 40v48c0 22.1-17.9 40-40 40h-48c-22.1 0-40-17.9-40-40V392z"/></svg>`
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withRouterConfig({ onSameUrlNavigation: 'reload' }),
      withViewTransitions()
    ),
    provideHttpClient(withXhr()),
    provideAnimations(),
    { provide: LOCALE_ID, useValue: 'en' },
    importProvidersFrom(NxExpertModule, NxIsoDateModule),
    // Must come AFTER NxIsoDateModule so it overrides that module's default
    // NX_DATE_FORMATS ('L' → US format). Forces DD-MM-YYYY app-wide.
    { provide: NX_DATE_FORMATS, useValue: APP_DATE_FORMATS },
    provideAllianzIcons(),
    // The A1 theme is more than tokens: dropdown, datefield, timefield, message,
    // icon, grid, pagination, popover, sidebar, tooltip and file-uploader read
    // this flag and render/behave differently in A1 (radio indicator in
    // dropdown options, 5 years per row in the date picker, A1 icons, ...).
    // Without it "Switch to A1" only re-coloured NDBX components. Follows the
    // DEV banner theme toggle live (NxAllianzOneModule would hard-code it on).
    {
      provide: ALLIANZ_ONE,
      useFactory: () => {
        const theme = inject(ThemeService);
        return { enabled: computed(() => isA1(theme.theme())) };
      }
    },
    // CDK's dialog focus-trap defaults to autoFocus: 'first-tabbable' — in
    // every modal header here (close button, then title), the close (×)
    // button is that first tabbable element, so it shows its focus-visible
    // ring the instant ANY modal opens, before the user ever pressed Tab.
    // 'dialog' focuses the modal panel itself instead — still traps focus,
    // still fully keyboard-accessible, just doesn't ring a random header
    // button on open. Global provider — every NxDialogService.open() call
    // in the app inherits this, not just the one this was found on.
    //
    // MUST be a real NxModalConfig instance, not a bare `{ autoFocus }`
    // object — NxDialogService.open() does
    // `_applyConfigDefaults(config, this._defaultOptions || new NxModalConfig())`,
    // so once this token is provided at all, its value becomes the ENTIRE
    // defaults object with no fallback merge onto NxModalConfig's own
    // class defaults. A bare object silently dropped hasBackdrop (defaults
    // to true on the class) — every modal in the app lost its dimmed
    // backdrop until this was caught.
    {
      provide: NX_MODAL_DEFAULT_OPTIONS,
      useFactory: () => {
        const config = new NxModalConfig();
        config.autoFocus = 'dialog';
        return config;
      }
    },
    {
      provide: NX_ICON_INITIALIZER,
      useFactory: (sanitizer: DomSanitizer) => (registry: NxIconRegistry) => {
        // Register only the small set of non-Allianz icons we need (e.g. `grid`).
        Object.entries(SVG_ICONS).forEach(([name, svg]) => {
          registry.addSvgIconLiteral(name, sanitizer.bypassSecurityTrustHtml(svg));
        });
      },
      deps: [DomSanitizer],
      multi: true
    },
    // Matches the <link disabled> state in index.html to whichever theme
    // ('ndbx' | 'a1') was last picked via the dev banner's toggle.
    provideAppInitializer(() => inject(ThemeService).sync()),
    // `?pt=<ticket>&ac=<AC>`: apply that scenario before the first render (TicketService).
    // Resolves at once when the param is absent, which is every normal page load.
    provideAppInitializer(() => inject(TicketService).applyFromUrl())
  ]
};
