import { Component, inject, input, numberAttribute, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { CleanerApi, Rule, errorMessage } from './api';
import { JobForm } from './job-form';
import { LiveUpdates } from './live-updates';
import { RuleForm } from './rule-form';
import { RunJob } from './run-job';

@Component({
  imports: [RouterLink, JobForm, RuleForm],
  providers: [RunJob],
  template: `
    <nav class="crumbs" aria-label="Breadcrumb">
      <a routerLink="/jobs">Jobs</a> <span>/</span> Job details
    </nav>
    @if (job.error()) {
      <p class="notice error" role="alert">{{ message(job.error()) }}</p>
      <button class="secondary" type="button" (click)="job.reload()">Retry</button>
    } @else if (job.hasValue()) {
      @let current = job.value();
      <header class="page-header">
        <div>
          <h1>{{ current.name }}</h1>
          <p>
            <code>{{ current.expression }}</code> · {{ current.timeZone }} ·
            {{ current.enabled ? 'Enabled' : 'Disabled' }}
          </p>
        </div>
        <div class="actions">
          <a class="secondary button" [routerLink]="['/jobs', jobId(), 'executions']">History</a>
          <button
            class="primary"
            type="button"
            (click)="run.start(jobId())"
            [disabled]="
              !current.enabled || run.pending() !== null || live.runningJobs().has(jobId())
            "
          >
            {{ run.pending() === jobId() ? 'Starting…' : 'Run now' }}
          </button>
        </div>
      </header>

      @if (run.error()) {
        <p class="notice error" role="alert">{{ run.error() }}</p>
      }
      @if (error()) {
        <p class="notice error" role="alert">{{ error() }}</p>
      }
      @if (editingJob()) {
        <app-job-form [job]="current" (cancelled)="editingJob.set(false)" (saved)="jobSaved()" />
      } @else {
        <section class="panel">
          <header class="panel-header">
            <h2>Schedule</h2>
            <div class="actions">
              <button
                class="secondary compact"
                type="button"
                (click)="editingJob.set(true)"
                [disabled]="busy()"
              >
                Edit job
              </button>
              <button
                class="danger compact"
                type="button"
                (click)="deleteJob(current.name)"
                [disabled]="busy()"
              >
                Delete job
              </button>
            </div>
          </header>
          <dl class="facts">
            <div>
              <dt>Cron expression</dt>
              <dd>
                <code>{{ current.expression }}</code>
              </dd>
            </div>
            <div>
              <dt>Time zone</dt>
              <dd>{{ current.timeZone }}</dd>
            </div>
            <div>
              <dt>Scheduling</dt>
              <dd>{{ current.enabled ? 'Enabled' : 'Disabled' }}</dd>
            </div>
          </dl>
        </section>
      }

      <section class="panel">
        <header class="panel-header">
          <h2>Cleanup rules</h2>
          <button
            class="secondary compact"
            type="button"
            (click)="ruleEditor.set('new')"
            [disabled]="ruleEditor() !== null || busy()"
          >
            + Add rule
          </button>
        </header>
        @if (ruleEditor() !== null) {
          <app-rule-form
            [jobId]="jobId()"
            [rule]="editingRule()"
            (saved)="ruleSaved()"
            (cancelled)="ruleEditor.set(null)"
          />
        }
        @if (rules.error()) {
          <div class="panel-body">
            <p class="notice error" role="alert">{{ message(rules.error()) }}</p>
            <button class="secondary" type="button" (click)="rules.reload()">Retry</button>
          </div>
        } @else if (rules.hasValue()) {
          @if (rules.value().length) {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Rule</th>
                    <th>Pattern</th>
                    <th>Policy</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (rule of rules.value(); track rule.id; let index = $index) {
                    <tr>
                      <td>
                        <strong>{{ rule.name }}</strong><small
                          >{{ rule.type === 'FILE' ? 'Files' : 'Directories' }} ·
                          {{ rule.enabled ? 'Enabled' : 'Disabled' }}</small
                        >
                      </td>
                      <td>
                        <code class="path">{{ rule.pattern }}</code>
                      </td>
                      <td>
                        @if (rule.maxSizeMb !== null) {
                          <div>{{ rule.maxSizeMb }} MiB</div>
                        }
                        @if (rule.maxAgeExpression) {
                          <div>{{ rule.maxAgeExpression }}</div>
                        }
                        @if (rule.directoryAction) {
                          <div>
                            {{
                              rule.directoryAction === 'EMPTY' ? 'Empty directory' : 'Delete oldest'
                            }}
                          </div>
                        }
                      </td>
                      <td class="table-actions">
                        <button
                          class="secondary compact"
                          type="button"
                          (click)="move(index, -1)"
                          [attr.aria-label]="'Move ' + rule.name + ' up'"
                          [disabled]="index === 0 || busy() || ruleEditor() !== null"
                        >
                          ↑
                        </button>
                        <button
                          class="secondary compact"
                          type="button"
                          (click)="move(index, 1)"
                          [attr.aria-label]="'Move ' + rule.name + ' down'"
                          [disabled]="
                            index === rules.value().length - 1 || busy() || ruleEditor() !== null
                          "
                        >
                          ↓
                        </button>
                        <button
                          class="secondary compact"
                          type="button"
                          (click)="ruleEditor.set(rule)"
                          [disabled]="busy() || ruleEditor() !== null"
                        >
                          Edit
                        </button>
                        <button
                          class="danger compact"
                          type="button"
                          (click)="deleteRule(rule)"
                          [disabled]="busy() || ruleEditor() !== null"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty">
              <h3>No cleanup rules</h3>
              <p>Add a rule to choose what this job cleans.</p>
            </div>
          }
        } @else {
          <p class="panel-body" role="status">Loading cleanup rules…</p>
        }
      </section>
    } @else {
      <p class="panel-body" role="status">Loading job…</p>
    }
  `,
})
export class JobPage {
  private readonly api = inject(CleanerApi);
  private readonly router = inject(Router);
  readonly live = inject(LiveUpdates);
  readonly run = inject(RunJob);
  readonly jobId = input.required({ transform: numberAttribute });
  readonly job = rxResource({
    params: () => this.jobId(),
    stream: ({ params }) => this.api.job(params),
  });
  readonly rules = rxResource({
    params: () => this.jobId(),
    stream: ({ params }) => this.api.rules(params),
  });
  readonly editingJob = signal(false);
  readonly ruleEditor = signal<Rule | 'new' | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = errorMessage;

  editingRule() {
    const rule = this.ruleEditor();
    return rule === 'new' ? null : rule;
  }

  jobSaved() {
    this.editingJob.set(false);
    this.job.reload();
  }

  ruleSaved() {
    this.ruleEditor.set(null);
    this.rules.reload();
  }

  async move(index: number, offset: number) {
    if (!this.rules.hasValue()) return;
    const list = this.rules.value();
    const rule = list[index];
    const neighbor = list[index + offset];
    if (!rule || !neighbor) return;
    await this.changeRules(this.api.swapRules(rule.id, neighbor.id));
  }

  async deleteRule(rule: Rule) {
    if (!window.confirm(`Delete the rule “${rule.name}”?`)) return;
    await this.changeRules(
      this.api.deleteRule(rule.id),
      'This rule has execution history and cannot be deleted.',
    );
  }

  async deleteJob(name: string) {
    if (this.busy() || !window.confirm(`Delete the job “${name}”?`)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.deleteJob(this.jobId()));
      await this.router.navigate(['/jobs']);
    } catch (error) {
      this.error.set(
        this.mutationError(
          error,
          'Remove the job’s rules first. Jobs with execution history cannot be deleted.',
        ),
      );
    } finally {
      this.busy.set(false);
    }
  }

  private async changeRules(operation: Observable<unknown>, conflict?: string) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(operation);
      this.rules.reload();
    } catch (error) {
      this.error.set(this.mutationError(error, conflict));
    } finally {
      this.busy.set(false);
    }
  }

  private mutationError(error: unknown, conflict?: string) {
    if (
      conflict &&
      error &&
      typeof error === 'object' &&
      'status' in error &&
      error.status === 409
    ) {
      return conflict;
    }
    return errorMessage(error);
  }
}
