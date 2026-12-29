import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CleanerApi, errorMessage } from './api';

@Injectable()
export class RunJob {
  private readonly api = inject(CleanerApi);
  private readonly router = inject(Router);
  readonly pending = signal<number | null>(null);
  readonly error = signal('');

  async start(id: number) {
    if (this.pending() !== null) return;
    this.pending.set(id);
    this.error.set('');
    try {
      const execution = await firstValueFrom(this.api.runJob(id));
      await this.router.navigate(['/executions', execution.id]);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.pending.set(null);
    }
  }
}
