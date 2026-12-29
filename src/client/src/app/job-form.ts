import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormField, form, pattern, required, validate } from '@angular/forms/signals';
import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { Cron } from 'croner';
import { firstValueFrom } from 'rxjs';
import { CleanerApi, Job, JobFields, errorMessage } from './api';
import { CronSchedule, DEFAULT_CRON } from './cron-schedule';

@Component({
  selector: 'app-job-form',
  imports: [CronSchedule, FormField, HlmButtonImports, HlmInputImports],
  template: `
    <form class="editor job-editor" (submit)="save($event)" novalidate>
      <header class="editor-heading">
        <h2>{{ job() ? 'Edit job' : 'New job' }}</h2>
      </header>
      <div class="field-grid">
        <label class="editor-label"
          >Job name <input hlmInput [formField]="fields.name" placeholder="Application logs"
        /></label>
        <label class="editor-label"
          >Time zone
          <input hlmInput [formField]="fields.timeZone" placeholder="UTC" spellcheck="false"
        /></label>
      </div>
      <app-cron-schedule [formField]="fields.expression" [timeZone]="model().timeZone" />
      <label class="checkbox mt-5"
        ><input type="checkbox" [formField]="fields.enabled" /> Enable scheduling</label
      >
      @if (attempted() && fields().invalid()) {
        <div class="notice error mt-4" role="alert">
          @for (issue of fields().errorSummary(); track $index) {
            <div>{{ issue.message || 'Check the highlighted field.' }}</div>
          }
        </div>
      }
      @if (error()) {
        <p class="notice error mt-4" role="alert">{{ error() }}</p>
      }
      <div class="actions editor-footer">
        <button hlmBtn type="submit" [disabled]="saving()">
          {{ saving() ? 'Saving…' : 'Save job' }}
        </button>
        <button
          hlmBtn
          variant="outline"
          type="button"
          (click)="cancelled.emit()"
          [disabled]="saving()"
        >
          Cancel
        </button>
      </div>
    </form>
  `,
})
export class JobForm {
  private readonly api = inject(CleanerApi);
  readonly job = input<Job | null>(null);
  readonly saved = output<Job>();
  readonly cancelled = output<void>();
  readonly attempted = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');

  readonly model = linkedSignal<JobFields>(() => {
    const job = this.job();
    return {
      name: job?.name ?? '',
      expression: job?.expression ?? DEFAULT_CRON,
      timeZone: job?.timeZone ?? 'UTC',
      enabled: job?.enabled ?? true,
    };
  });

  readonly fields = form(this.model, (path) => {
    required(path.name, { message: 'Enter a job name.' });
    pattern(path.name, /\S/, { message: 'Enter a job name.' });
    validate(path.expression, ({ value }) => {
      return Cron.validate(value().trim()).valid
        ? null
        : { kind: 'cron', message: 'Enter a valid cron expression or run time.' };
    });
    validate(path.timeZone, ({ value }) => {
      try {
        new Intl.DateTimeFormat(undefined, { timeZone: value().trim() });
        return null;
      } catch {
        return {
          kind: 'timeZone',
          message: 'Enter a valid time zone, such as UTC or Europe/Athens.',
        };
      }
    });
  });

  async save(event: Event) {
    event.preventDefault();
    this.attempted.set(true);
    this.error.set('');
    if (this.fields().invalid() || this.saving()) return;

    this.saving.set(true);
    const job = this.job();
    const { name, expression, timeZone, enabled } = this.model();
    const fields = {
      name: name.trim(),
      expression: expression.trim(),
      timeZone: timeZone.trim(),
      enabled,
    };
    try {
      const saved = await firstValueFrom(
        job ? this.api.updateJob(job.id, fields) : this.api.createJob(fields),
      );
      this.saved.emit(saved);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
