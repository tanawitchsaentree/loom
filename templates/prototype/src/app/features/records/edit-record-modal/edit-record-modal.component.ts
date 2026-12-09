import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NxButtonModule } from '@allianz/ng-aquila/button';
import { NxDropdownModule } from '@allianz/ng-aquila/dropdown';
import { NxFormfieldModule } from '@allianz/ng-aquila/formfield';
import { NxIconModule } from '@allianz/ng-aquila/icon';
import { NxInputModule } from '@allianz/ng-aquila/input';
import { NX_MODAL_DATA, NxDialogService, NxModalModule, NxModalRef } from '@allianz/ng-aquila/modal';

import { RECORD_STATUS_OPTIONS } from '../../../core/config/status.config';
import { RecordStatus, SampleRecord } from '../../../core/models/record.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData
} from '../../../shared/components/confirm-dialog/confirm-dialog.component';

export interface EditRecordModalData {
  record: SampleRecord;
}

// BLESSED: edit modal. Reactive form in NDBX formfields, the shared modal layout mixin, small
// buttons in the footer, and Save goes through a confirm window before anything changes.
@Component({
  selector: 'app-edit-record-modal',
  imports: [
    ReactiveFormsModule,
    NxButtonModule,
    NxDropdownModule,
    NxFormfieldModule,
    NxIconModule,
    NxInputModule,
    NxModalModule
  ],
  templateUrl: './edit-record-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './edit-record-modal.component.scss'
})
export class EditRecordModalComponent {
  private readonly data = inject<EditRecordModalData>(NX_MODAL_DATA);
  private readonly ref = inject<NxModalRef<EditRecordModalComponent, Partial<SampleRecord>>>(NxModalRef);
  private readonly dialog = inject(NxDialogService);

  readonly statusOptions = RECORD_STATUS_OPTIONS;
  readonly reference = this.data.record.reference;
  readonly form = inject(FormBuilder).nonNullable.group({
    title: [this.data.record.title, [Validators.required, Validators.maxLength(120)]],
    team: [this.data.record.team, Validators.required],
    status: [this.data.record.status as RecordStatus, Validators.required],
    notes: [this.data.record.notes]
  });

  cancel(): void {
    this.ref.close();
  }

  async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const confirm = this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Save changes?',
        message: `The changes to ${this.reference} are saved for everyone viewing this prototype.`,
        confirmLabel: 'Save',
        hideIcon: true
      } satisfies ConfirmDialogData,
      width: '480px',
      maxWidth: '92vw'
    });
    if (await firstValueFrom(confirm.afterClosed())) this.ref.close(this.form.getRawValue());
  }
}
