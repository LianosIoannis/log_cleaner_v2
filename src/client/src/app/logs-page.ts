import { DatePipe } from '@angular/common';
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
import { HlmInputImports } from '@ui/input';
import { CleanerApi, errorMessage } from './api';
import { LiveUpdates } from './live-updates';
import { outcomeClass, outcomeLabels } from './log-outcome';

@Component({
  imports: [DatePipe, RouterLink, HlmBadgeImports, HlmButtonImports, HlmInputImports],
  template: `
    <header class="page-header">
      <div>
        <h1>Logs</h1>
        <p>Find saved file and directory results across all cleanup jobs.</p>
      </div>
      <button
        hlmBtn
        variant="outline"
        type="button"
        (click)="refresh()"
        [disabled]="logs.isLoading()"
      >
        Refresh
      </button>
    </header>

    <section class="panel" aria-labelledby="log-list">
      <header class="panel-header"><h2 id="log-list">Target results</h2></header>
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
          >Outcome
          <select #outcomeFilter [value]="outcome()" (change)="outcome.set(outcomeFilter.value)">
            <option value="">All outcomes</option>
            @for (choice of outcomes; track choice.value) {
              <option [value]="choice.value">{{ choice.label }}</option>
            }
          </select>
        </label>
        <form
          class="log-search"
          role="search"
          (submit)="$event.preventDefault(); search.set(pathSearch.value.trim())"
        >
          <label class="editor-label"
            >Search path or reason
            <input hlmInput #pathSearch type="search" maxlength="300" placeholder="app.log" />
          </label>
          <button hlmBtn variant="outline" type="submit">Search</button>
          @if (search()) {
            <button
              hlmBtn
              variant="ghost"
              type="button"
              (click)="pathSearch.value = ''; search.set('')"
            >
              Clear
            </button>
          }
        </form>
      </div>

      @if (logs.error()) {
        <div class="panel-body">
          <p class="notice error" role="alert">{{ message(logs.error()) }}</p>
          <button hlmBtn variant="outline" type="button" (click)="logs.reload()">Retry</button>
        </div>
      } @else if (logs.hasValue()) {
        @if (logs.value().items.length) {
          <div class="table-wrap">
            <table class="log-table">
              <thead>
                <tr>
                  <th>Target and reason</th>
                  <th>Outcome</th>
                  <th>Job and rule</th>
                  <th>Run</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of logs.value().items; track entry.id) {
                  <tr>
                    <td>
                      <code class="path">{{ entry.targetPath }}</code>
                      @if (entry.reason) {
                        <small class="break-words">{{ entry.reason }}</small>
                      }
                    </td>
                    <td>
                      <span
                        hlmBadge
                        variant="ghost"
                        [class]="'badge ' + statusClass(entry.outcome)"
                        >{{ labels[entry.outcome] }}</span
                      >
                    </td>
                    <td>
                      <a class="row-title" [routerLink]="['/jobs', entry.job.id]">{{
                        entry.job.name
                      }}</a><small>{{ entry.ruleName }}</small>
                    </td>
                    <td>
                      <a
                        class="text-link whitespace-nowrap"
                        [routerLink]="['/executions', entry.executionId]"
                        >Run #{{ entry.executionId }}</a
                      >
                    </td>
                    <td class="whitespace-nowrap">{{ entry.createdAt | date: 'medium' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty">
            <h3>
              {{ jobId() || outcome() || search() ? 'No matching logs' : 'No target results yet' }}
            </h3>
            <p>
              {{
                jobId() || outcome() || search()
                  ? 'Try another filter or search term.'
                  : 'Results appear after cleanup processes a file or directory.'
              }}
            </p>
          </div>
        }
        @if (page() > 1 || logs.value().hasMore) {
          <nav class="pagination" aria-label="Log pages">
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
              [disabled]="!logs.value().hasMore"
            >
              Next
            </button>
          </nav>
        }
      } @else {
        <p class="panel-body" role="status">Loading logs…</p>
      }
    </section>
  `,
})
export class LogsPage {
  private readonly api = inject(CleanerApi);
  private readonly live = inject(LiveUpdates);
  readonly jobId = signal('');
  readonly outcome = signal('');
  readonly search = signal('');
  private readonly filters = computed(() => ({
    jobId: this.jobId(),
    outcome: this.outcome(),
    search: this.search(),
  }));
  readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  readonly jobs = rxResource({ stream: () => this.api.jobs() });
  readonly logs = rxResource({
    params: () => ({ page: this.page(), ...this.filters() }),
    stream: ({ params }) => this.api.logs(params.page, params.jobId, params.outcome, params.search),
  });
  readonly message = errorMessage;
  readonly labels = outcomeLabels;
  readonly statusClass = outcomeClass;
  readonly outcomes = Object.entries(this.labels).map(([value, label]) => ({ value, label }));

  constructor() {
    effect(() => {
      if (this.live.revision()) untracked(() => this.logs.reload());
    });
  }

  refresh() {
    this.jobs.reload();
    this.logs.reload();
  }
}
