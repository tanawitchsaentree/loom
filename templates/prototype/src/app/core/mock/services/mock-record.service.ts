import { Injectable, computed, inject } from '@angular/core';

import { MockStateService } from '../state/mock-state.service';
import { SampleRecord } from '../../models/record.model';

// What a real API service would offer, answered from mock state. Screens inject this, never the
// state service or the JSON, so swapping in a real backend later touches one file.
@Injectable({ providedIn: 'root' })
export class MockRecordService {
  private readonly state = inject(MockStateService);

  readonly all = computed(() => this.state.records());
  readonly openCount = computed(() => this.all().filter(r => r.status !== 'done').length);

  byId(id: string): SampleRecord | undefined {
    return this.all().find(r => r.id === id);
  }

  save(id: string, patch: Partial<SampleRecord>): void {
    this.state.updateRecord(id, patch);
  }
}
