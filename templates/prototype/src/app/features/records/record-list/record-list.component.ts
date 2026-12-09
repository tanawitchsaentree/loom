import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NxFormfieldModule } from '@allianz/ng-aquila/formfield';
import { NxIconModule } from '@allianz/ng-aquila/icon';
import { NxInputModule } from '@allianz/ng-aquila/input';
import { NxTableModule } from '@allianz/ng-aquila/table';

import { MockRecordService } from '../../../core/mock/services/mock-record.service';
import { RECORD_STATUS } from '../../../core/config/status.config';
import { SampleRecord } from '../../../core/models/record.model';
import { AppDatePipe } from '../../../shared/pipes/app-date.pipe';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { StatusChipComponent } from '../../../shared/components/status-chip/status-chip.component';

// BLESSED: list page. Page header, one filter field, a table with an empty state for "no data"
// and "no match", status as a chip, the whole row opens the detail page.
@Component({
  selector: 'app-record-list',
  imports: [
    ReactiveFormsModule,
    NxFormfieldModule,
    NxIconModule,
    NxInputModule,
    NxTableModule,
    AppDatePipe,
    EmptyStateComponent,
    PageHeaderComponent,
    StatusChipComponent
  ],
  templateUrl: './record-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './record-list.component.scss'
})
export class RecordListComponent {
  private readonly records = inject(MockRecordService);
  private readonly router = inject(Router);

  readonly status = RECORD_STATUS;
  readonly search = new FormControl('', { nonNullable: true });
  private readonly term = toSignal(this.search.valueChanges, { initialValue: '' });

  readonly all = this.records.all;
  readonly shown = computed(() => {
    const t = this.term().trim().toLowerCase();
    if (!t) return this.all();
    return this.all().filter(r => `${r.reference} ${r.title} ${r.team}`.toLowerCase().includes(t));
  });

  open(r: SampleRecord): void {
    void this.router.navigate(['/records', r.id]);
  }
}
