import { provideNgIconsConfig } from '@ng-icons/core';
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideZonelessChangeDetection(), provideSpartanHlm(), provideNgIconsConfig({ strokeWidth: 1.25 })],
};
