import { HlmButtonImports } from '@ui/button';
import { HlmBadgeImports } from '@ui/badge';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCalendarClock,
  lucideCircleCheck,
  lucideCirclePause,
  lucideFolderOpen,
  lucidePlus,
} from '@ng-icons/lucide';
import { HlmCard } from '@ui/card';
import { CleanerApi, errorMessage } from './api';
import { CronDescription } from './cron-description';
import { JobForm } from './job-form';
import { LiveUpdates } from './live-updates';
import { RunJob } from './run-job';

@Component({
  imports: [
    HlmButtonImports,
    HlmBadgeImports,
    HlmCard,
    NgIcon,
    RouterLink,
    JobForm,
    CronDescription,
  ],
  providers: [
    RunJob,
    provideIcons({
      lucideCalendarClock,
      lucideCircleCheck,
      lucideCirclePause,
      lucideFolderOpen,
      lucidePlus,
    }),
  ],
  template: `
    <header class="page-header">
      <div>
        <h1>Jobs</h1>
        <p>Manage cleanup schedules and monitor recent activity.</p>
      </div>
      <button hlmBtn size="lg" type="button" (click)="creating.set(true)" [disabled]="creating()">
        <ng-icon name="lucidePlus" aria-hidden="true" /> New job
      </button>
    </header>

    @if (creating()) {
      <app-job-form (saved)="closeEditor(true)" (cancelled)="closeEditor(false)" />
    }

    @if (jobs.hasValue()) {
      <div class="summary">
        <div hlmCard class="summary-card">
          <span class="summary-icon"
            ><ng-icon name="lucideCalendarClock" aria-hidden="true"
          /></span>
          <strong>{{ jobs.value().length }}</strong><small>Total jobs</small>
        </div>
        <div hlmCard class="summary-card">
          <span class="summary-icon"><ng-icon name="lucideCircleCheck" aria-hidden="true" /></span>
          <strong>{{ enabledCount() }}</strong><small>Enabled</small>
        </div>
        <div hlmCard class="summary-card">
          <span class="summary-icon"><ng-icon name="lucideCirclePause" aria-hidden="true" /></span>
          <strong>{{ jobs.value().length - enabledCount() }}</strong><small>Disabled</small>
        </div>
      </div>
    }

    @if (run.error()) {
      <p class="notice error" role="alert">{{ run.error() }}</p>
    }

    <section class="panel" aria-labelledby="job-list-title">
      <header class="panel-header"><h2 id="job-list-title">Cleanup jobs</h2></header>
      @if (jobs.error()) {
        <div class="panel-body">
          <p class="notice error" role="alert">{{ message(jobs.error()) }}</p>
          <button hlmBtn variant="outline" type="button" (click)="jobs.reload()">Retry</button>
        </div>
      } @else if (jobs.hasValue()) {
        @if (jobs.value().length) {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Schedule</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (job of jobs.value(); track job.id) {
                  <tr>
                    <td>
                      <a class="row-title" [routerLink]="['/jobs', job.id]">{{ job.name }}</a>
                    </td>
                    <td>
                      <span>{{ (job.expression | cronDescription) || job.expression }}</span>
                      <small
                        ><code>{{ job.expression }}</code> · {{ job.timeZone }}</small
                      >
                    </td>
                    <td>
                      @if (live.runningJobs().has(job.id)) {
                        <span hlmBadge variant="ghost" class="badge running">Running</span>
                      } @else if (job.enabled) {
                        <span hlmBadge variant="ghost" class="badge completed">Enabled</span>
                      } @else {
                        <span hlmBadge variant="ghost" class="badge">Disabled</span>
                      }
                    </td>
                    <td class="table-actions">
                      <a
                        hlmBtn
                        variant="ghost"
                        size="sm"
                        [routerLink]="['/jobs', job.id, 'executions']"
                        >History</a
                      >
                      <button
                        hlmBtn
                        variant="outline"
                        size="sm"
                        type="button"
                        (click)="run.start(job.id)"
                        [disabled]="
                          !job.enabled || run.pending() !== null || live.runningJobs().has(job.id)
                        "
                      >
                        {{ run.pending() === job.id ? 'Starting…' : 'Run now' }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty">
            <span class="empty-icon"><ng-icon name="lucideFolderOpen" aria-hidden="true" /></span>
            <h3>No cleanup jobs yet</h3>
            <p>Create a job to schedule your first cleanup.</p>
            <button
              type="button"
              hlmBtn
              variant="outline"
              (click)="creating.set(true)"
              [disabled]="creating()"
            >
              Create a job
            </button>
          </div>
        }
      } @else {
        <p class="panel-body" role="status">Loading jobs…</p>
      }
    </section>
  `,
})
export class JobsPage {
  private readonly api = inject(CleanerApi);
  readonly live = inject(LiveUpdates);
  readonly run = inject(RunJob);
  readonly creating = signal(false);
  readonly jobs = rxResource({ stream: () => this.api.jobs() });
  readonly enabledCount = computed(() =>
    this.jobs.hasValue() ? this.jobs.value().filter((job) => job.enabled).length : 0,
  );
  readonly message = errorMessage;

  closeEditor(refresh: boolean) {
    this.creating.set(false);
    if (refresh) this.jobs.reload();
  }
}
