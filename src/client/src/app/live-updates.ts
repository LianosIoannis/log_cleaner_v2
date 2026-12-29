import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { API } from './api';

type Connection = 'Connecting' | 'Live' | 'Reconnecting';

const EVENTS = ['job-started', 'job-finished', 'rule-started', 'rule-finished', 'rule-event'];

@Injectable({ providedIn: 'root' })
export class LiveUpdates {
  private readonly connectionState = signal<Connection>('Connecting');
  private readonly version = signal(0);
  private readonly jobRuns = signal<ReadonlySet<number>>(new Set());
  private readonly source = new EventSource(`${API}/events`);
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;

  readonly connection = this.connectionState.asReadonly();
  readonly revision = this.version.asReadonly();
  readonly runningJobs = this.jobRuns.asReadonly();

  constructor() {
    this.source.addEventListener('ready', () => {
      this.connectionState.set('Live');
      this.version.update((version) => version + 1);
    });
    this.source.addEventListener('error', () => {
      this.connectionState.set('Reconnecting');
      this.jobRuns.set(new Set());
    });

    for (const event of EVENTS) {
      this.source.addEventListener(event, (message: MessageEvent<string>) => {
        if (event === 'job-started' || event === 'job-finished') {
          const execution: { cronJobId: number } = JSON.parse(message.data);
          const jobs = new Set(this.jobRuns());
          if (event === 'job-started') jobs.add(execution.cronJobId);
          else jobs.delete(execution.cronJobId);
          this.jobRuns.set(jobs);
        }

        if (this.refreshTimer !== undefined) return;
        this.refreshTimer = setTimeout(() => {
          this.refreshTimer = undefined;
          this.version.update((version) => version + 1);
        }, 200);
      });
    }

    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.refreshTimer);
      this.source.close();
    });
  }
}
