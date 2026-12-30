import { HlmButtonImports } from '@ui/button';
import { HlmBadgeImports } from '@ui/badge';
import { DatePipe, DecimalPipe, TitleCasePipe } from '@angular/common';
import {
  Component,
  computed,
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
import { outcomeClass, outcomeLabels } from './log-outcome';

@Component({
  imports: [HlmButtonImports, HlmBadgeImports, RouterLink, DatePipe, DecimalPipe, TitleCasePipe],
  template: `
    <nav class="crumbs" aria-label="Breadcrumb">
      <a routerLink="/runs">Runs</a>
      @if (execution.hasValue()) {
        <span>/</span>
        <a [routerLink]="['/jobs', execution.value().cronJobId, 'executions']">Execution history</a>
      }
    </nav>
    <header class="page-header">
      <div>
        <h1>Run #{{ executionId() }}</h1>
        <p>Rule results and saved target activity</p>
      </div>
      @if (execution.hasValue()) {
        <span hlmBadge variant="ghost" [class]="'badge ' + execution.value().state.toLowerCase()">{{
          execution.value().state | titlecase
        }}</span>
      }
    </header>
    @if (execution.error()) {
      <p class="notice error" role="alert">{{ message(execution.error()) }}</p>
      <button hlmBtn variant="outline" type="button" (click)="execution.reload()">Retry</button>
    } @else if (execution.hasValue()) {
      @let run = execution.value();
      <section class="panel">
        <header class="panel-header"><h2>Execution details</h2></header>
        <dl class="facts">
          <div>
            <dt>Started</dt>
            <dd>{{ run.startedAt | date: 'medium' }}</dd>
          </div>
          <div>
            <dt>Finished</dt>
            <dd>{{ run.finishedAt ? (run.finishedAt | date: 'medium') : '—' }}</dd>
          </div>
          <div>
            <dt>Rules executed</dt>
            <dd>{{ run.ruleExecutions.length }}</dd>
          </div>
        </dl>
      </section>
      <section class="panel">
        <header class="panel-header"><h2>Outcome totals</h2></header>
        <dl class="facts">
          <div>
            <dt>Deleted</dt>
            <dd>{{ run.outcomeCounts.DELETED | number }}</dd>
          </div>
          <div>
            <dt>Skipped</dt>
            <dd>{{ run.outcomeCounts.SKIPPED | number }}</dd>
          </div>
          <div>
            <dt>Read failures</dt>
            <dd>{{ run.outcomeCounts.READ_FAILED | number }}</dd>
          </div>
          <div>
            <dt>Delete failures</dt>
            <dd>{{ run.outcomeCounts.DELETE_FAILED | number }}</dd>
          </div>
        </dl>
      </section>
      <section class="panel">
        <header class="panel-header"><h2>Rule results</h2></header>
        <div class="results">
          <div class="rule-list" aria-label="Executed rules">
            @for (rule of run.ruleExecutions; track rule.id) {
              <button
                type="button"
                class="rule-button"
                [class.selected]="selectedRule() === rule.id"
                [attr.aria-pressed]="selectedRule() === rule.id"
                (click)="selectedRule.set(rule.id)"
              >
                <strong>{{
                  ruleNames().get(rule.cleanupRuleId) || 'Rule #' + rule.cleanupRuleId
                }}</strong>
                <small
                  >{{ rule._count.ruleEvents }} results ·
                  {{ rule.finishedAt ? 'Finished' : 'Running' }}</small
                >
              </button>
            } @empty {
              <div class="panel-body">No rule executions yet.</div>
            }
          </div>
          @if (selectedRule() !== null) {
            <div class="result-detail">
              @if (events.error()) {
                <div class="panel-body">
                  <p class="notice error" role="alert">{{ message(events.error()) }}</p>
                  <button hlmBtn variant="outline" type="button" (click)="events.reload()">
                    Retry
                  </button>
                </div>
              } @else if (events.hasValue()) {
                @if (events.value().items.length) {
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Target path</th>
                          <th>Outcome</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (event of events.value().items; track event.id) {
                          <tr>
                            <td>
                              <code class="path">{{ event.targetPath }}</code>
                            </td>
                            <td>
                              <span
                                hlmBadge
                                variant="ghost"
                                [class]="'badge ' + outcomeClass(event.outcome)"
                                >{{ outcomes[event.outcome] }}</span
                              >
                            </td>
                            <td>{{ event.reason || '—' }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                } @else {
                  <div class="empty">
                    <h3>No target results</h3>
                    <p>Results appear after the cleanup handler finishes processing the rule.</p>
                  </div>
                }
                <nav class="pagination" aria-label="Target result pages">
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
                    [disabled]="!events.value().hasMore"
                  >
                    Next
                  </button>
                </nav>
              } @else {
                <p class="panel-body" role="status">Loading target results…</p>
              }
            </div>
          }
        </div>
      </section>
    } @else {
      <p class="panel-body" role="status">Loading execution…</p>
    }
  `,
})
export class ExecutionPage {
  private readonly api = inject(CleanerApi);
  private readonly live = inject(LiveUpdates);
  readonly executionId = input.required({ transform: numberAttribute });
  readonly execution = rxResource({
    params: () => this.executionId(),
    stream: ({ params }) => this.api.execution(params),
  });
  private readonly rules = rxResource({
    params: () => (this.execution.hasValue() ? this.execution.value().cronJobId : undefined),
    stream: ({ params }) => this.api.rules(params),
  });
  readonly ruleNames = computed(
    () =>
      new Map(this.rules.hasValue() ? this.rules.value().map((rule) => [rule.id, rule.name]) : []),
  );
  readonly selectedRule = linkedSignal({
    source: () => (this.execution.hasValue() ? this.execution.value().ruleExecutions : []),
    computation: (rules, previous): number | null => {
      const selected = previous?.value;
      return rules.find((rule) => rule.id === selected)?.id ?? rules[0]?.id ?? null;
    },
  });
  readonly page = linkedSignal(() => {
    this.selectedRule();
    return 1;
  });
  readonly events = rxResource({
    params: () => {
      const rule = this.selectedRule();
      return rule === null ? undefined : { rule, page: this.page() };
    },
    stream: ({ params }) => this.api.events(params.rule, params.page),
  });
  readonly message = errorMessage;
  readonly previous = (page: number) => page - 1;
  readonly next = (page: number) => page + 1;
  readonly outcomes = outcomeLabels;
  readonly outcomeClass = outcomeClass;

  constructor() {
    let refreshedRevision = 0;
    effect(() => {
      const revision = this.live.revision();
      if (revision === refreshedRevision || this.execution.isLoading()) return;
      if (this.execution.reload()) refreshedRevision = revision;
    });
    effect(() => {
      if (this.live.revision()) untracked(() => this.events.reload());
    });
  }
}
