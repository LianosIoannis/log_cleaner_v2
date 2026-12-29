import { DatePipe, TitleCasePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { HlmBadgeImports } from '@ui/badge';
import { HlmButtonImports } from '@ui/button';
import { CleanerApi, errorMessage } from './api';
import { LiveUpdates } from './live-updates';

@Component({
  imports: [DatePipe, TitleCasePipe, RouterLink, HlmBadgeImports, HlmButtonImports],
  template: `
    <header class="page-header">
      <div>
        <h1>Runs</h1>
        <p>Review scheduled and manual cleanup across all jobs.</p>
      </div>
      <button
        hlmBtn
        variant="outline"
        type="button"
        (click)="refresh()"
        [disabled]="runs.isLoading()"
      >
        Refresh
      </button>
    </header>

    <section class="panel" aria-labelledby="run-list">
      <header class="panel-header"><h2 id="run-list">Execution history</h2></header>
      <div class="filter-bar">
        <label class="editor-label"
          >Job
          <select #jobFilter [value]="jobId()" (change)="jobId.set(jobFilter.value)">
            <option value="">All jobs</option>
            @if (jobs.hasValue()) {
              @for (job of jobs.value(); track job.id) {
                <option [value]="job.id">{{ job.name }}</option>
              }
            }
          </select>
        </label>
        <label class="editor-label"
          >Status
          <select #stateFilter [value]="state()" (change)="state.set(stateFilter.value)">
            <option value="">All statuses</option>
            <option value="RUNNING">Running</option>
            <option value="COMPLETED">Completed</option>
            <option value="FAILED">Failed</option>
          </select>
        </label>
      </div>

      @if (runs.error()) {
        <div class="panel-body">
          <p class="notice error" role="alert">{{ message(runs.error()) }}</p>
          <button hlmBtn variant="outline" type="button" (click)="runs.reload()">Retry</button>
        </div>
      } @else if (runs.hasValue()) {
        @if (runs.value().items.length) {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Run</th>
                  <th>Job</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Finished</th>
                </tr>
              </thead>
              <tbody>
                @for (run of runs.value().items; track run.id) {
                  <tr>
                    <td>
                      <a class="row-title" [routerLink]="['/executions', run.id]"
                        >Run #{{ run.id }}</a
                      >
                    </td>
                    <td>
                      <a class="text-link" [routerLink]="['/jobs', run.cronJob.id]">{{
                        run.cronJob.name
                      }}</a>
                    </td>
                    <td>
                      <span hlmBadge variant="ghost" [class]="'badge ' + run.state.toLowerCase()">{{
                        run.state | titlecase
                      }}</span>
                    </td>
                    <td class="whitespace-nowrap">{{ run.startedAt | date: 'medium' }}</td>
                    <td class="whitespace-nowrap">
                      {{ run.finishedAt ? (run.finishedAt | date: 'medium') : '—' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty">
            <h3>{{ jobId() || state() ? 'No matching runs' : 'No cleanup runs yet' }}</h3>
            <p>
              {{
                jobId() || state()
                  ? 'Choose a different job or status.'
                  : 'Runs appear here when cleanup starts.'
              }}
            </p>
          </div>
        }
        @if (page() > 1 || runs.value().hasMore) {
          <nav class="pagination" aria-label="Run pages">
            <button
              hlmBtn
              variant="outline"
              size="sm"
              type="button"
              (click)="page.set(page() - 1)"
              [disabled]="page() === 1"
            >
              Previous
            </button>
            <span>Page {{ page() }}</span>
            <button
              hlmBtn
              variant="outline"
              size="sm"
              type="button"
              (click)="page.set(page() + 1)"
              [disabled]="!runs.value().hasMore"
            >
              Next
            </button>
          </nav>
        }
      } @else {
        <p class="panel-body" role="status">Loading runs…</p>
      }
    </section>
  `,
})
export class RunsPage {
  private readonly api = inject(CleanerApi);
  private readonly live = inject(LiveUpdates);
  readonly jobId = signal('');
  readonly state = signal('');
  private readonly filters = computed(() => ({ jobId: this.jobId(), state: this.state() }));
  readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  readonly jobs = rxResource({ stream: () => this.api.jobs() });
  readonly runs = rxResource({
    params: () => ({ page: this.page(), ...this.filters() }),
    stream: ({ params }) => this.api.runs(params.page, params.jobId, params.state),
  });
  readonly message = errorMessage;

  constructor() {
    effect(() => {
      if (this.live.revision()) untracked(() => this.runs.reload());
    });
  }

  refresh() {
    this.jobs.reload();
    this.runs.reload();
  }
}
