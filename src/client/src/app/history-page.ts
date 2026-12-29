import { HlmButtonImports } from '@ui/button';
import { HlmBadgeImports } from '@ui/badge';
import { DatePipe, TitleCasePipe } from '@angular/common';
import {
  Component,
  effect,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { CleanerApi, errorMessage } from './api';
import { LiveUpdates } from './live-updates';

@Component({
  imports: [HlmButtonImports, HlmBadgeImports, DatePipe, TitleCasePipe, RouterLink],
  template: `
    <nav class="crumbs" aria-label="Breadcrumb">
      <a routerLink="/jobs">Jobs</a> <span>/</span>
      <a [routerLink]="['/jobs', jobId()]">{{
        job.hasValue() ? job.value().name : 'Job details'
      }}</a>
    </nav>
    <header class="page-header">
      <div>
        <h1>Execution history</h1>
        <p>{{ job.hasValue() ? job.value().name : 'Saved cleanup runs' }}</p>
      </div>
    </header>
    <section class="panel" aria-labelledby="runs-heading">
      <header class="panel-header"><h2 id="runs-heading">Runs</h2></header>
      @if (history.error()) {
        <div class="panel-body">
          <p class="notice error" role="alert">{{ message(history.error()) }}</p>
          <button type="button" hlmBtn variant="outline" (click)="history.reload()">Retry</button>
        </div>
      } @else if (history.hasValue()) {
        @if (history.value().items.length) {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Execution</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Finished</th>
                </tr>
              </thead>
              <tbody>
                @for (execution of history.value().items; track execution.id) {
                  <tr>
                    <td>
                      <a class="row-title" [routerLink]="['/executions', execution.id]"
                        >Run #{{ execution.id }}</a
                      >
                    </td>
                    <td>
                      <span
                        hlmBadge
                        variant="ghost"
                        [class]="'badge ' + execution.state.toLowerCase()"
                        >{{ execution.state | titlecase }}</span
                      >
                    </td>
                    <td>{{ execution.startedAt | date: 'medium' }}</td>
                    <td>
                      {{ execution.finishedAt ? (execution.finishedAt | date: 'medium') : '—' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty">
            <h3>No executions on this page</h3>
            <p>Saved runs appear here after cleanup starts.</p>
          </div>
        }
        <nav class="pagination" aria-label="Execution pages">
          <button
            type="button"
            hlmBtn
            variant="outline"
            size="sm"
            (click)="page.update(previous)"
            [disabled]="page() === 1"
          >
            Previous
          </button>
          <span>Page {{ page() }}</span>
          <button
            type="button"
            hlmBtn
            variant="outline"
            size="sm"
            (click)="page.update(next)"
            [disabled]="!history.value().hasMore"
          >
            Next
          </button>
        </nav>
      } @else {
        <p class="panel-body" role="status">Loading execution history…</p>
      }
    </section>
  `,
})
export class HistoryPage {
  private readonly api = inject(CleanerApi);
  private readonly live = inject(LiveUpdates);
  readonly jobId = input.required({ transform: numberAttribute });
  readonly page = linkedSignal(() => {
    this.jobId();
    return 1;
  });
  readonly job = rxResource({
    params: () => this.jobId(),
    stream: ({ params }) => this.api.job(params),
  });
  readonly history = rxResource({
    params: () => ({ id: this.jobId(), page: this.page() }),
    stream: ({ params }) => this.api.executions(params.id, params.page),
  });
  readonly message = errorMessage;
  readonly previous = (page: number) => page - 1;
  readonly next = (page: number) => page + 1;

  constructor() {
    effect(() => {
      if (this.live.revision()) untracked(() => this.history.reload());
    });
  }
}
