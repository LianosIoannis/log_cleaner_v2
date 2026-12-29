# Application classes

This document describes the existing service functions and proposes responsibilities for the remaining application components. The generated Prisma models represent persisted data and should not contain the cleanup or scheduling operations described here.

## Services and proposed components

### `CronJobService`

The cron job service currently provides functions to create, update, and delete cron jobs through Prisma. The operations below describe the intended service responsibilities; not all are implemented.

**Operations**

- `create(input)`: validate and persist a job and its rules.
- `update(id, input)`: validate and update job configuration.
- `setEnabled(id, enabled)`: enable or disable a job.
- `getById(id)`: load a job and its rules.
- `listEnabled()`: return enabled jobs for scheduler registration.
- `delete(id)`: delete a job only when its related records allow it; surface the database restriction rather than silently deleting execution history.

### `CleanupRuleService`

The cleanup rule service provides functions to manage rules belonging to a cron job.

**Operations**

- `createCleanupRule(data)`: validate and add a rule at the end of its job's order. The service assigns its position.
- `updateCleanupRule(input)`: validate and update a rule; its position and cron job cannot be changed through this operation.
- `deleteCleanupRule(id)`: remove a rule and compact the remaining positions.
- `swapCleanupRulePositions(firstRuleId, secondRuleId)`: exchange the positions of two distinct rules belonging to the same job in a transaction.

Create and update validate that rule fields match the rule type. The database requires each position to be unique within its job. Rule deletion is restricted when execution history references the rule, and the database error is returned to the caller.

### Cron execution service

The cron execution service manages execution records; it does not run cleanup rules.

**Operations**

- `startCronExecution(cronJobId)`: validate the job ID and create a `RUNNING` execution.
- `finishCronExecution(id, state)`: set `finishedAt` and transition a running execution to `COMPLETED` or `FAILED`. A missing or already-finished execution is rejected.

### Rule execution service

The rule execution service manages execution records; it does not match targets or run cleanup rules.

**Operations**

- `startRuleExecution(cronExecutionId, cleanupRuleId)`: validate the IDs, verify the rule and cron execution belong to the same job, and create a rule execution. It rejects a rule already started in that cron execution.
- `finishRuleExecution(id)`: set `finishedAt` on an unfinished rule execution. A missing or already-finished execution is rejected.

The schema declares a unique constraint on `(cronExecutionId, cleanupRuleId)` to enforce one execution per rule and cron execution at the database level.

### Cron scheduler

`startCronScheduler()` checks enabled jobs at startup, every five minutes, and after job configuration changes through the API. The job runner uses Croner to calculate the latest scheduled time in the job's time zone. If that time is on or after the job's creation and there is no execution since then, it starts the job once. Manual runs and failed attempts both count as executions.

The scheduler stops its timer and waits for active checks during shutdown. The worker waits for active cleanup runs before closing Prisma.

### Cron job runner

The runner runs one enabled cron job and coordinates its `CronExecution` lifecycle using the cron execution service.

**Operations**

- `startCronJob(jobId)`: load the enabled rules in order and create a `RUNNING` execution unless the job is disabled or already running. Run each rule in sequence, then set `finishedAt` and the final state. The API can return the initial execution while cleanup runs.
- `runCronJob(jobId)`: start the job and wait for the execution to finish.

A target-level metadata read failure should be recorded as a `READ_FAILED` event, and a deletion failure as a `DELETE_FAILED` event. A run-level failure should mark the `CronExecution` as `FAILED`; successful completion sets it to `COMPLETED`.

### Cleanup rule runner

The runner executes one rule within a cron execution and coordinates its `RuleExecution` timestamps using the rule execution service.

**Operations**

- `runCleanupRule(cronExecutionId, rule)`: create a `RuleExecution`, delegate discovery and cleanup according to rule type, persist the resulting events, and set `finishedAt`.

The runner records a `RuleEvent` for each target with an outcome of `DELETED`, `SKIPPED`, `READ_FAILED`, or `DELETE_FAILED`. An invalid directory configuration produces a warning in the process logs and the job continues with the next rule.

### `FileCleanupHandler`

The file cleanup handler discovers and processes files for an entire file rule.

**Operations**

- `cleanupFiles(rule)`: discover targets using Tinyglobby, process them one at a time, and return an array of outcomes and optional reasons for the runner to record.

The handler uses last modification time for age, and `maxSizeMb` is measured in units of 1,048,576 bytes. A file qualifies for deletion if its size exceeds `maxSizeMb` or its age exceeds the duration parsed from `maxAgeExpression`. When both are configured, either condition is sufficient.

Discovery uses Tinyglobby with symbolic-link following disabled. An explicitly named symlinked directory prefix can still be traversed, so files inside it can be deleted. Tinyglobby can suppress directory-read errors and return incomplete matches. Metadata read failures produce `READ_FAILED` results; deletion failures produce `DELETE_FAILED` results. The filesystem may still change between inspection and deletion.

Consider an async generator in the future so the runner can record each result as it is produced rather than waiting for the whole rule.

### `DirectoryCleanupHandler`

The directory cleanup handler discovers and processes directories for an entire directory rule.

**Operations**

- `cleanupDirectories(rule)`: discover matching directories, process them one at a time, and return outcomes for the runner to record.

Directory size is the sum of regular file sizes, including hidden files and files in nested directories. Symbolic links are not followed or counted. Either action runs only when that size exceeds `maxSizeMb`.

`EMPTY` attempts to remove all immediate entries, including hidden entries and symbolic links, recursively removing ordinary directories without following links. `DELETE_OLDEST` attempts to remove immediate entries in last-modified order, including whole subdirectories. It recalculates the size after each attempt and stops when the measured size is at or below the limit, no entries remain, or the size cannot be read. A symbolic link can be removed as an entry without removing its target.

A directory at or below the limit produces a `SKIPPED` result. An initial metadata or contents read failure produces `READ_FAILED` without deleting entries from that directory. If a size recalculation fails after a deletion, the handler preserves earlier results, adds `READ_FAILED`, and stops processing that directory. Deletion failures produce `DELETE_FAILED`; the handler continues with remaining entries unless size recalculation fails.

For a missing or nonpositive size limit or a missing action, the current handler returns `SKIPPED` with an empty `targetPath` rather than throwing. It does not independently check that the size is finite; the cleanup rule service performs that validation.

Directory discovery uses the same Tinyglobby options and limitations as file discovery. Sizes and contents can change between inspection and deletion.

### `ExecutionHistoryService`

Reads execution history for presentation or reporting.

**Operations**

- `listCronExecutions(cronJobId, options)`: return paginated runs and their rule executions.
- `getCronExecution(id)`: return one run with its rule events.
- `summarize(cronExecutionId)`: derive processed, deleted, skipped, and failed counts by grouping `RuleEvent` records by outcome.

Do not persist duplicate count fields; derive these values from events.

## Typical runtime call flow

```text
startCronScheduler()
  -> startCronJob(jobId)
      -> startCronExecution(jobId)
      -> runCleanupRule(cronExecutionId, rule)
          -> startRuleExecution(cronExecutionId, cleanupRuleId)
          -> cleanupFiles(rule) or directory cleanup handler
          -> persist each RuleEvent
          -> finishRuleExecution(id)
      -> finishCronExecution(id, state)
```

Configuration changes follow a separate path:

```text
CronJobService / CleanupRuleService
  -> validate input
  -> persist configuration through Prisma
  -> Check current schedules in the worker
```

## Implementation notes

- The cleanup worker owns Prisma access. The API and the scheduler submit whole service transactions or reads to the worker's FIFO database queue. Filesystem cleanup runs outside that queue.
- Keep target-level errors distinguishable from run-level errors so a failed deletion can be recorded without automatically hiding the outcome of the rest of the run.
- Use the cleanup rule service for ordering changes so positions are managed consistently.
- Croner validates expressions and calculates scheduled times. Picomatch validates rule globs, Tinyglobby discovers file and directory targets, and `parse-duration` parses age limits.
