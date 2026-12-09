import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NxButtonModule } from '@allianz/ng-aquila/button';
import { NxIconModule } from '@allianz/ng-aquila/icon';

import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { MockRecordService } from '../../core/mock/services/mock-record.service';
import { PROJECT } from '../../core/config/project.config';

// The landing page of a fresh project: what is here and where to start. Replace it with your
// product's real start page when you build the first screen.
@Component({
  selector: 'app-home',
  imports: [RouterLink, NxButtonModule, NxIconModule, PageHeaderComponent],
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './home.component.scss'
})
export class HomeComponent {
  readonly project = PROJECT;
  readonly openCount = inject(MockRecordService).openCount;
}
