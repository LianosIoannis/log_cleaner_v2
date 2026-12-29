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

### `CronScheduler`

Owns the in-memory Croner schedules for enabled jobs.

**Operations**

- `start()`: load enabled jobs and register their schedules.
- `reload()`: refresh schedules after job configuration changes.
- `stop()`: stop and clear registered schedules.
- `register(job)`: schedule one job using its expression and time zone.

When a schedule fires, it asks `CronJobRunner` to execute that job. The scheduler should avoid registering duplicate schedules for the same job.

### `CronJobRunner`

The proposed runner will run one cron job and coordinate its `CronExecution` lifecycle using the cron execution service.

**Operations**

- `run(jobId)`: create a `RUNNING` execution, load enabled rules ordered by position, run each rule once in sequence, and set `finishedAt` and the final state.
- `runRule(rule, cronExecution)`: delegate a rule to `CleanupRuleRunner`.

A target-level metadata read failure should be recorded as a `READ_FAILED` event, and a deletion failure as a `DELETE_FAILED` event. A run-level failure should mark the `CronExecution` as `FAILED`; successful completion sets it to `COMPLETED`.

### `CleanupRuleRunner`

The proposed runner will execute one rule within a cron execution and coordinate its `RuleExecution` timestamps using the rule execution service.

**Operations**

- `run(rule, cronExecution)`: create a `RuleExecution`, delegate discovery and cleanup according to rule type, persist the resulting events, and set `finishedAt`.

The runner should record a `RuleEvent` for each target with an outcome of `DELETED`, `SKIPPED`, `READ_FAILED`, or `DELETE_FAILED`. It should not add a separate state to `RuleExecution`.

### `FileCleanupHandler`

The file cleanup handler discovers and processes files for an entire file rule.

**Operations**

- `cleanupFiles(rule)`: discover targets using Tinyglobby, process them one at a time, and return an array of outcomes and optional reasons for the runner to record.

The handler uses last modification time for age, and `maxSizeMb` is measured in units of 1,048,576 bytes. A file qualifies for deletion if its size exceeds `maxSizeMb` or its age exceeds the duration parsed from `maxAgeExpression`. When both are configured, either condition is sufficient.

Discovery uses Tinyglobby with symbolic-link following disabled. An explicitly named symlinked directory prefix can still be traversed, so files inside it can be deleted. Tinyglobby can suppress directory-read errors and return incomplete matches. Metadata read failures produce `READ_FAILED` results; deletion failures produce `DELETE_FAILED` results. The filesystem may still change between inspection and deletion.

Consider an async generator in the future so the runner can record each result as it is produced rather than waiting for the whole rule.

### `DirectoryCleanupHandler`

Applies a directory rule to matched directories.

**Operations**

- `process(rule, directoryPath)`: perform the configured directory action and return the events for affected targets.
- `empty(directoryPath)`: remove the directory's contents.
- `deleteOldestUntilWithinLimit(directoryPath, maxSizeMb)`: remove contents one at a time, oldest first, until the directory is within its size limit.

Run either directory action only when the directory's size exceeds `maxSizeMb`. `DELETE_OLDEST` stops when the size is at or below the limit.

### `ExecutionHistoryService`

Reads execution history for presentation or reporting.

**Operations**

- `listCronExecutions(cronJobId, options)`: return paginated runs and their rule executions.
- `getCronExecution(id)`: return one run with its rule events.
- `summarize(cronExecutionId)`: derive processed, deleted, skipped, and failed counts by grouping `RuleEvent` records by outcome.

Do not persist duplicate count fields; derive these values from events.

## Typical runtime call flow

```text
CronScheduler
  -> CronJobRunner.run(jobId)
      -> startCronExecution(jobId)
      -> CleanupRuleRunner.run(rule, cronExecution)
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
  -> CronScheduler.reload() when schedules may have changed
```

## Implementation notes

- Pass the shared Prisma client into future services/runners that need persistence where practical; the current services import it directly. Keep database access out of filesystem handlers where practical.
- Keep target-level errors distinguishable from run-level errors so a failed deletion can be recorded without automatically hiding the outcome of the rest of the run.
- Use the cleanup rule service for ordering changes so positions are managed consistently.
- Croner is installed and used to validate expressions; scheduling is not implemented yet. Picomatch validates rule globs, Tinyglobby discovers file targets, and `parse-duration` parses age limits. The runners and directory cleanup are not implemented yet.
