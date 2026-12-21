# Application classes

This document proposes the application classes and their responsibilities. The classes are not implemented yet; the cron job service currently provides create, update, and delete functions. The generated Prisma models represent persisted data and should not contain the cleanup or scheduling operations described here.

## Proposed classes

### `CronJobService`

Manages cron job configuration and persistence through Prisma.

**Operations**

- `create(input)`: validate and persist a job and its rules.
- `update(id, input)`: validate and update job configuration.
- `setEnabled(id, enabled)`: enable or disable a job.
- `getById(id)`: load a job and its rules.
- `listEnabled()`: return enabled jobs for scheduler registration.
- `delete(id)`: delete a job only when its related records allow it; surface the database restriction rather than silently deleting execution history.

### `CleanupRuleService`

Manages rules belonging to a cron job.

**Operations**

- `create(cronJobId, input)`: validate and add a rule at a position.
- `update(id, input)`: validate and update a rule.
- `delete(id)`: remove a rule and compact the remaining positions.
- `reorder(cronJobId, orderedRuleIds)`: persist the new order and compact positions.
- `validate(input)`: check that the rule type and optional fields are compatible.

The database requires each position to be unique within its job. Rule deletion is restricted when execution history references the rule, so the service should report that constraint to its caller.

### `CronScheduler`

Owns the in-memory Croner schedules for enabled jobs.

**Operations**

- `start()`: load enabled jobs and register their schedules.
- `reload()`: refresh schedules after job configuration changes.
- `stop()`: stop and clear registered schedules.
- `register(job)`: schedule one job using its expression and time zone.

When a schedule fires, it asks `CronJobRunner` to execute that job. The scheduler should avoid registering duplicate schedules for the same job.

### `CronJobRunner`

Runs one cron job and manages its `CronExecution` lifecycle.

**Operations**

- `run(jobId)`: create a `RUNNING` execution, load enabled rules ordered by position, run each rule once in sequence, and set `finishedAt` and the final state.
- `runRule(rule, cronExecution)`: delegate a rule to `CleanupRuleRunner`.

A target-level deletion failure should be recorded as a `DELETE_FAILED` event. A run-level failure should mark the `CronExecution` as `FAILED`; successful completion sets it to `COMPLETED`.

### `CleanupRuleRunner`

Executes one rule within a cron execution and manages its `RuleExecution` timestamps.

**Operations**

- `run(rule, cronExecution)`: create a `RuleExecution`, find matching targets, delegate according to rule type, persist the resulting events, and set `finishedAt`.
- `findTargets(rule)`: use the rule's glob pattern and type to find matching paths.

The runner should record a `RuleEvent` for each target with an outcome of `DELETED`, `SKIPPED`, or `DELETE_FAILED`. It should not add a separate state to `RuleExecution`.

### `FileCleanupHandler`

Applies a file rule to matched files.

**Operations**

- `process(rule, filePath)`: evaluate the configured file conditions, perform the applicable operation, and return the event outcome and optional reason.

The `maxAgeExpression` value is a duration string parsed with `parse-duration`. The precise semantics of `maxSizeMb` for file rules still need to be defined before this handler is implemented.

### `DirectoryCleanupHandler`

Applies a directory rule to matched directories.

**Operations**

- `process(rule, directoryPath)`: perform the configured directory action and return the events for affected targets.
- `empty(directoryPath)`: remove the directory's contents.
- `deleteOldestUntilWithinLimit(directoryPath, maxSizeMb)`: remove contents one at a time, oldest first, until the directory is within its size limit.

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
      -> CleanupRuleRunner.run(rule, cronExecution)
          -> FileCleanupHandler.process(...) or DirectoryCleanupHandler.process(...)
          -> persist RuleEvent records
      -> finish CronExecution
```

Configuration changes follow a separate path:

```text
CronJobService / CleanupRuleService
  -> validate input
  -> persist configuration through Prisma
  -> CronScheduler.reload() when schedules may have changed
```

## Implementation notes

- Pass the shared Prisma client into services/runners that need persistence; keep database access out of filesystem handlers where practical.
- Keep target-level errors distinguishable from run-level errors so a failed deletion can be recorded without automatically hiding the outcome of the rest of the run.
- Use the `CleanupRuleService` for all rule ordering changes so position compaction is applied consistently.
- Croner is installed and used to validate expressions; scheduling is not implemented yet. Glob matching and `parse-duration` dependencies and implementations have not yet been added.
