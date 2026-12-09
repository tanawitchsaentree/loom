import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { environment } from '../environments/environment';
import { DevBannerComponent } from './features/dev-banner/dev-banner.component';
import { ToastStackComponent } from './shared/components/toast/toast-stack.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, DevBannerComponent, ToastStackComponent],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.scss'
})
export class App {
  readonly showBanner = environment.devBannerMode !== 'off';
}
