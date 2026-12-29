import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormField, form, pattern, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { CleanerApi, Job, JobFields, errorMessage } from './api';

@Component({
  selector: 'app-job-form',
  imports: [FormField],
  template: `
    <form class="editor" (submit)="save($event)" novalidate>
      <h2>{{ job() ? 'Edit job' : 'New job' }}</h2>
      <div class="field-grid">
        <label>Job name <input [formField]="fields.name" placeholder="Application logs" /></label>
        <label>Time zone <input [formField]="fields.timeZone" placeholder="UTC" /></label>
        <label
          >Cron expression
          <input class="mono" [formField]="fields.expression" placeholder="0 2 * * *" />
          <small>Example: 0 2 * * * runs daily at 02:00 in the selected time zone.</small>
        </label>
        <label class="checkbox"
          ><input type="checkbox" [formField]="fields.enabled" /> Enabled</label
        >
      </div>
      @if (attempted() && fields().invalid()) {
        <p class="notice error" role="alert">Enter a name, cron expression, and time zone.</p>
      }
      @if (error()) {
        <p class="notice error" role="alert">{{ error() }}</p>
      }
      <div class="actions">
        <button class="primary" type="submit" [disabled]="saving()">
          {{ saving() ? 'Saving…' : 'Save job' }}
        </button>
        <button type="button" class="secondary" (click)="cancelled.emit()" [disabled]="saving()">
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

  private readonly model = linkedSignal<JobFields>(() => {
    const job = this.job();
    return {
      name: job?.name ?? '',
      expression: job?.expression ?? '',
      timeZone: job?.timeZone ?? 'UTC',
      enabled: job?.enabled ?? true,
    };
  });

  readonly fields = form(this.model, (path) => {
    required(path.name);
    pattern(path.name, /\S/);
    required(path.expression);
    pattern(path.expression, /\S/);
    required(path.timeZone);
    pattern(path.timeZone, /\S/);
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
