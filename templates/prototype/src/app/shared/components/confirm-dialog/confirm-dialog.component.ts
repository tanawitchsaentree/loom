import { Component, inject, ChangeDetectionStrategy } from '@angular/core';

import { NxModalModule, NxModalRef, NX_MODAL_DATA } from '@allianz/ng-aquila/modal';
import { NxButtonModule } from '@allianz/ng-aquila/button';
import { NxIconModule } from '@allianz/ng-aquila/icon';
import { NxMessageModule } from '@allianz/ng-aquila/message';

/** One field's before/after, rendered as a row in the dialog's change table. */
export interface ConfirmDialogChange {
  label: string;
  original: string;
  updated: string;
}

export interface ConfirmDialogData {
  title: string;
  message: string;
  /** Field / Original / Updated rows. Shown only with showChanges (see below). */
  changes?: ConfirmDialogChange[];
  confirmLabel?: string;
  cancelLabel?: string;
  // Info-only window ("Got it"): one button, no second one that does the
  // same thing. The X still closes it.
  acknowledgeOnly?: boolean;
  confirmDanger?: boolean;
  // A normal "are you sure" confirm needs no warning triangle.
  hideIcon?: boolean;
  // Opt-in: render `changes` as the Field / Original / Updated table. Use it for
  // a multi-field edit; every other confirm keeps the plain message.
  showChanges?: boolean;
  // Extra line under the table (e.g. which sections get "Review needed").
  note?: string;
  // Opt-in: show `note` as an NDBX warning message, for notes that say something
  // else will change too.
  noteContext?: 'warning';
}

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [NxModalModule, NxButtonModule, NxIconModule, NxMessageModule],
  templateUrl: './confirm-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './confirm-dialog.component.scss'
})
export class ConfirmDialogComponent {
  readonly data = inject<ConfirmDialogData>(NX_MODAL_DATA);
  readonly modalRef = inject<NxModalRef<ConfirmDialogComponent, boolean>>(NxModalRef);

  onCancel(): void {
    this.modalRef.close(false);
  }
  onConfirm(): void {
    this.modalRef.close(true);
  }
}
