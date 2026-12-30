# Backend modules

The backend uses service functions over Prisma models, with orchestration in the scheduler, worker, and runners.

| Module | Responsibility |
| --- | --- |
| [`web/server.ts`](../src/app/web/server.ts) | Starts the worker, serves the Hono API on loopback, and serves the Angular bundle when `CLIENT_DIR` is configured. |
| [`web/routes.ts`](../src/app/web/routes.ts) | Validates HTTP input, forwards commands, maps errors to HTTP responses, and streams progress over SSE. |
| [`web/worker-client.ts`](../src/app/web/worker-client.ts) | Forks the worker and correlates IPC commands and replies. It forwards progress messages to the SSE handlers. |
| [`main.ts`](../src/app/main.ts) | Starts the scheduler, handles IPC commands, and coordinates worker shutdown. |
| [`worker/operations.ts`](../src/app/worker/operations.ts) | Dispatches API commands and implements reads for jobs, rules, runs, and logs. |
| [`db/prisma.ts`](../src/app/db/prisma.ts) and [`db/queue.ts`](../src/app/db/queue.ts) | Configure Prisma with the SQLite adapter and serialize database operations and service transactions in FIFO order. |

## Configuration services

[The job service](../src/app/services/cron-job.ts) exports `createCronJob`, `updateCronJob`, and `deleteCronJob`. It validates cron expressions with Croner and time zones with `Intl.DateTimeFormat`. Enable or disable a job through `updateCronJob`. Worker commands load and list jobs, and the scheduler reads enabled job IDs when it checks schedules.

[The rule service](../src/app/services/cleanup-rule.ts) exports `createCleanupRule`, `updateCleanupRule`, `deleteCleanupRule`, and `swapCleanupRulePositions`. It validates absolute globs and the field combinations for each rule type, assigns positions, and swaps the positions of two rules in the same job. A rule stays with its original job. SQLite rejects deletions when dependent history references the record.

## Scheduling and execution

- [`startCronScheduler`](../src/app/scheduler/cron-scheduler.ts) sets a Croner timer for each enabled job and checks for missed runs at startup, every five minutes, and after job create, update, or delete commands. Both paths use the same job-start checks. Shutdown stops the timers and waits for active checks.
- [`startCronJob`](../src/app/runners/cron-job-runner.ts) reserves a job, loads its enabled rules in order, and creates a `RUNNING` execution. It returns the execution and a completion promise. `runCronJob` waits for that promise. The worker waits for active jobs before disconnecting Prisma.
- [The cron execution service](../src/app/services/cron-execution.ts) creates and finishes run records. Finishing sets `finishedAt` and either `COMPLETED` or `FAILED`.
- [The rule execution service](../src/app/services/rule-execution.ts) checks that the rule and run belong to the same job and starts one execution per rule in that run. It records when the rule finishes.

## Cleanup and event persistence

[`runCleanupRule`](../src/app/runners/cleanup-rule-runner.ts) starts a rule execution and delegates filesystem work to [`cleanupFiles`](../src/app/cleanup/file-cleanup.ts) or [`cleanupDirectories`](../src/app/cleanup/directory-cleanup.ts). The handlers use Tinyglobby and return results for the whole rule. See the [schema guide](../prisma/schema.md) for rule thresholds, directory actions, and matching behavior.

The runner warns about invalid directory configuration reported without a target path. It saves the remaining results in batches of up to 100 using [`createRuleEvents`](../src/app/services/rule-event.ts). Each batch is one FIFO queue operation. The runner publishes each saved record via [`publishProgress`](../src/app/runners/progress.ts) and yields between batches so the worker can receive other requests. The rule's finish time is set in a `finally` block.

Target read or deletion failures are saved as rule events. An error that escapes rule execution marks the run as failed.

## History and live updates

The worker's `getExecution` command returns the run, its rule executions with per-rule event counts, and `outcomeCounts` grouped across the whole run. The `listExecutions`, `listRuns`, `listEvents`, and `listLogs` commands handle paginated reads. Counts are derived from saved events and require no separate table or metric columns.

Progress travels from the worker over IPC to Hono, then to the browser over SSE. The Angular client uses those notifications to refresh visible data through the [HTTP API](web-api.md).
