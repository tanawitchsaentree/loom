import { Injectable, computed, signal } from '@angular/core';

import recordsSeed from '../data/records.json';
import personasSeed from '../data/personas.json';
import { Persona } from '../../models/persona.model';
import { SampleRecord } from '../../models/record.model';
import { ScenarioOverrides } from './scenario-overrides.model';

// Bump when anything in core/mock/data changes, or the cached state in sessionStorage hides
// the change (audit:state-version stops the commit otherwise). Say why in this comment.
// v1: first template data.
const STATE_VERSION = 1;
const STORAGE_KEY = 'mock-state';
const PERSONA_KEY = 'mock-persona';

interface MockState {
  version: number;
  records: SampleRecord[];
}

const seed = (): MockState => ({
  version: STATE_VERSION,
  records: (recordsSeed as SampleRecord[]).map(r => ({ ...r }))
});

/**
 * The single owner of mock data at runtime. Screens read it through mock services
 * (never the JSON files: audit:frozen-json), edits made in the app land here and survive a
 * reload in this tab, and ticket ACs change it only through apply(ScenarioOverrides).
 */
@Injectable({ providedIn: 'root' })
export class MockStateService {
  private readonly state = signal<MockState>(this.load());
  readonly records = computed(() => this.state().records);
  readonly personas = personasSeed as Persona[];
  private readonly personaId = signal<string>(
    localStorage.getItem(PERSONA_KEY) ?? this.personas[0].id
  );
  readonly persona = computed(
    () => this.personas.find(p => p.id === this.personaId()) ?? this.personas[0]
  );

  setPersona(id: string): void {
    this.personaId.set(id);
    localStorage.setItem(PERSONA_KEY, id);
  }

  updateRecord(id: string, patch: Partial<SampleRecord>): void {
    this.write(s => ({ ...s, records: s.records.map(r => (r.id === id ? { ...r, ...patch } : r)) }));
  }

  /** Back to the seed data. Called before every AC Apply. */
  reset(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    this.state.set(seed());
  }

  /** Apply one AC's stateOverrides on top of the seed. Mirror: scripts/audit-ac-logic.mjs. */
  apply(o: ScenarioOverrides | undefined): void {
    this.reset();
    if (!o) return;
    this.write(s => {
      let records = o.empty ? [] : s.records.map(r => ({ ...r }));
      if (o.recordStatuses) {
        records = records.map(r => (o.recordStatuses?.[r.id] ? { ...r, status: o.recordStatuses[r.id] } : r));
      }
      if (o.recordPatch) {
        const { id, patch } = o.recordPatch;
        records = records.map(r => (r.id === id ? { ...r, ...patch } : r));
      }
      for (const add of o.recordsAppend ?? []) {
        if (!records.some(r => r.id === add.id)) records.push({ ...add });
      }
      return { ...s, records };
    });
    if (o.activePersona) this.setPersona(o.activePersona);
  }

  private write(next: (s: MockState) => MockState): void {
    this.state.update(next);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.state()));
  }

  private load(): MockState {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const saved = raw ? (JSON.parse(raw) as MockState) : null;
      return saved && saved.version === STATE_VERSION ? saved : seed();
    } catch {
      return seed();
    }
  }
}
