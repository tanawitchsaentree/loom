import { ChangeDetectionStrategy, Component, Input, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NxButtonModule } from '@allianz/ng-aquila/button';
import { NxDialogService } from '@allianz/ng-aquila/modal';
import { NxIconModule } from '@allianz/ng-aquila/icon';

import { MockRecordService } from '../../../core/mock/services/mock-record.service';
import { MockStateService } from '../../../core/mock/state/mock-state.service';
import { RECORD_STATUS } from '../../../core/config/status.config';
import { RecordDetailStage } from '../../../core/scenario/scenario-stage.model';
import { ScenarioStageService } from '../../../core/scenario/scenario-stage.service';
import { SampleRecord } from '../../../core/models/record.model';
import { AppDatePipe } from '../../../shared/pipes/app-date.pipe';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { StatusChipComponent } from '../../../shared/components/status-chip/status-chip.component';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  EditRecordModalComponent,
  EditRecordModalData
} from '../edit-record-modal/edit-record-modal.component';

// BLESSED: detail page. Header with back + one primary action, cards of label/value rows, an
// edit in a modal that saves only after a confirm window (every save needs one), a toast after.
// It is a ScenarioStage: a ticket AC can land here and open the edit by itself.
@Component({
  selector: 'app-record-detail',
  imports: [
    DecimalPipe,
    NxButtonModule,
    NxIconModule,
    AppDatePipe,
    EmptyStateComponent,
    PageHeaderComponent,
    StatusChipComponent
  ],
  templateUrl: './record-detail.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './record-detail.component.scss'
})
export class RecordDetailComponent implements OnInit, OnDestroy, RecordDetailStage {
  private readonly stageSvc = inject(ScenarioStageService);
  private readonly records = inject(MockRecordService);
  private readonly dialog = inject(NxDialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly state = inject(MockStateService);
  private unregister?: () => void;

  readonly page = 'record-detail' as const;
  readonly status = RECORD_STATUS;
  readonly canEdit = computed(() => this.state.persona().canEdit);
  private readonly id = signal('');
  readonly record = computed(() => this.records.byId(this.id()));

  // The route param :recordId (app.routes.ts), bound by withComponentInputBinding().
  @Input('recordId') set routeId(v: string) {
    this.id.set(v);
  }
  get recordId(): string {
    return this.id();
  }

  ngOnInit(): void {
    this.unregister = this.stageSvc.register(this);
  }

  ngOnDestroy(): void {
    this.unregister?.();
  }

  back(): void {
    void this.router.navigate(['/records']);
  }

  async openEditAuto(): Promise<void> {
    await this.edit();
  }

  async edit(): Promise<void> {
    const r = this.record();
    if (!r) return;
    const ref = this.dialog.open(EditRecordModalComponent, {
      data: { record: r } satisfies EditRecordModalData,
      width: '640px',
      maxWidth: '92vw'
    });
    const patch = (await firstValueFrom(ref.afterClosed())) as Partial<SampleRecord> | undefined;
    if (!patch) return;
    this.records.save(r.id, patch);
    this.toast.success('Changes saved', `${r.reference} is up to date.`);
  }
}
