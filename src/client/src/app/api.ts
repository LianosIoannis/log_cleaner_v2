import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export const API = '/api';

export interface JobFields {
  name: string;
  expression: string;
  timeZone: string;
  enabled: boolean;
}

export interface Job extends JobFields {
  id: number;
}

export type RuleType = 'FILE' | 'DIRECTORY';
export type DirectoryAction = 'EMPTY' | 'DELETE_OLDEST';

export interface RuleFields {
  name: string;
  type: RuleType;
  pattern: string;
  enabled: boolean;
  maxSizeMb: number | null;
  maxAgeExpression: string | null;
  directoryAction: DirectoryAction | null;
}

export interface Rule extends RuleFields {
  id: number;
  position: number;
}

export interface Execution {
  id: number;
  cronJobId: number;
  state: 'RUNNING' | 'COMPLETED' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
}

export interface RuleExecution {
  id: number;
  cleanupRuleId: number;
  startedAt: string;
  finishedAt: string | null;
  _count: { ruleEvents: number };
}

export interface ExecutionDetail extends Execution {
  ruleExecutions: RuleExecution[];
  outcomeCounts: Record<RuleEvent['outcome'], number>;
}

export interface RuleEvent {
  id: number;
  targetPath: string;
  outcome: 'DELETED' | 'SKIPPED' | 'READ_FAILED' | 'DELETE_FAILED';
  reason: string | null;
  createdAt: string;
}

export interface RunSummary extends Execution {
  cronJob: Pick<Job, 'id' | 'name'>;
}

export interface LogEntry extends RuleEvent {
  executionId: number;
  job: Pick<Job, 'id' | 'name'>;
  ruleName: string;
}

interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  hasMore: boolean;
}

function filterParams(page: number, filters: Record<string, string>) {
  let params = new HttpParams().set('page', page);
  for (const [name, value] of Object.entries(filters)) {
    if (value) params = params.set(name, value);
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class CleanerApi {
  private readonly http = inject(HttpClient);

  jobs() {
    return this.http.get<Job[]>(`${API}/jobs`);
  }

  job(id: number) {
    return this.http.get<Job>(`${API}/jobs/${id}`);
  }

  createJob(fields: JobFields) {
    return this.http.post<Job>(`${API}/jobs`, fields);
  }

  updateJob(id: number, fields: JobFields) {
    return this.http.patch<Job>(`${API}/jobs/${id}`, fields);
  }

  deleteJob(id: number) {
    return this.http.delete<void>(`${API}/jobs/${id}`);
  }

  runJob(id: number) {
    return this.http.post<Execution>(`${API}/jobs/${id}/run`, null);
  }

  rules(jobId: number) {
    return this.http.get<Rule[]>(`${API}/jobs/${jobId}/rules`);
  }

  createRule(jobId: number, fields: RuleFields) {
    return this.http.post<Rule>(`${API}/rules`, { ...fields, cronJobId: jobId });
  }

  updateRule(id: number, fields: RuleFields) {
    return this.http.patch<Rule>(`${API}/rules/${id}`, fields);
  }

  deleteRule(id: number) {
    return this.http.delete<void>(`${API}/rules/${id}`);
  }

  swapRules(firstRuleId: number, secondRuleId: number) {
    return this.http.post<{ swapped: boolean }>(`${API}/rules/swap`, { firstRuleId, secondRuleId });
  }

  executions(jobId: number, page: number) {
    return this.http.get<Page<Execution>>(`${API}/jobs/${jobId}/executions`, { params: { page } });
  }

  execution(id: number) {
    return this.http.get<ExecutionDetail>(`${API}/executions/${id}`);
  }

  runs(page: number, jobId: string, state: string) {
    return this.http.get<Page<RunSummary>>(`${API}/executions`, {
      params: filterParams(page, { jobId, state }),
    });
  }

  logs(page: number, jobId: string, outcome: string, search: string) {
    return this.http.get<Page<LogEntry>>(`${API}/logs`, {
      params: filterParams(page, { jobId, outcome, search }),
    });
  }

  events(ruleExecutionId: number, page: number) {
    return this.http.get<Page<RuleEvent>>(`${API}/rule-executions/${ruleExecutionId}/events`, {
      params: { page },
    });
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (
      error.status === 0 ||
      error.status === 502 ||
      error.status === 503 ||
      error.status === 504
    ) {
      return 'Could not reach the log cleaner API. Make sure the backend is running.';
    }

    const body: unknown = error.error;
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }
  }

  return 'The request could not be completed. Try again.';
}
