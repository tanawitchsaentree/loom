import { Routes } from '@angular/router';

import { ShellComponent } from './features/layout/shell/shell.component';

// Every route a ticket AC can send a reviewer to must exist here (audit:prototype-links).
// Feature folders may add their own <name>.routes.ts; list them in scripts/audit-prototype-links.mjs.
export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        loadComponent: () => import('./features/home/home.component').then(m => m.HomeComponent)
      },
      {
        path: 'records',
        loadComponent: () =>
          import('./features/records/record-list/record-list.component').then(m => m.RecordListComponent)
      },
      {
        path: 'records/:recordId',
        loadComponent: () =>
          import('./features/records/record-detail/record-detail.component').then(
            m => m.RecordDetailComponent
          )
      }
    ]
  },
  { path: '**', redirectTo: 'home' }
];
