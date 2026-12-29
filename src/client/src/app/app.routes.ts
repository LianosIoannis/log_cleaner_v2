import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'jobs' },
  { path: 'jobs', loadComponent: () => import('./jobs-page').then((module) => module.JobsPage) },
  { path: 'runs', loadComponent: () => import('./runs-page').then((module) => module.RunsPage) },
  { path: 'logs', loadComponent: () => import('./logs-page').then((module) => module.LogsPage) },
  {
    path: 'jobs/:jobId/executions',
    loadComponent: () => import('./history-page').then((module) => module.HistoryPage),
  },
  {
    path: 'jobs/:jobId',
    loadComponent: () => import('./job-page').then((module) => module.JobPage),
  },
  {
    path: 'executions/:executionId',
    loadComponent: () => import('./execution-page').then((module) => module.ExecutionPage),
  },
  { path: '**', redirectTo: 'jobs' },
];
