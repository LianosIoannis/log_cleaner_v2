# Database schema

The Prisma schema in [`schema.prisma`](./schema.prisma) defines the configuration for scheduled log cleanup and records the results of each run. The database uses SQLite.

## Models and relationships

### `CronJob`

A scheduled cleanup job. It stores a human-readable name, a `node-cron` expression, a time zone, and whether the job is enabled.

- A job has many `CleanupRule` records.
- A job has many `CronExecution` records.
- `createdAt` is set when the record is created; `updatedAt` is maintained on updates.

### `CleanupRule`

A cleanup operation belonging to one cron job. `position` determines its order within that job. `pattern` is a glob used to match files or directories.

- `type` is `FILE` or `DIRECTORY`.
- File rules can use `maxSizeMb` and `maxAgeExpression`. The age value is a duration string parsed with `parse-duration`.
- Directory rules use `directoryAction`. `EMPTY` empties the matched directory; `DELETE_OLDEST` removes its oldest contents one at a time until the configured `maxSizeMb` limit is satisfied.
- Rules can be enabled or disabled independently of their job.
- `(cronJobId, position)` is unique, so two rules in one job cannot have the same position.
- `(id, cronJobId)` is unique to support composite relationships that ensure execution records refer to a rule belonging to the same job.

Applicability of the optional fields depends on `type` and `directoryAction`; enforce those combinations in application validation.

### `CronExecution`

One record for each run of a cron job. `startedAt` defaults to the creation time. `finishedAt` remains empty until the run ends. `state` tracks whether the run is `RUNNING`, `COMPLETED`, or `FAILED`.

- A cron execution belongs to one `CronJob`.
- `(id, cronJobId)` is unique and is used to ensure its rule executions belong to the same job.

### `RuleExecution`

Records one cleanup rule's participation in a cron execution, including its start and finish times.

- It references both a `CronExecution` and a `CleanupRule`.
- Composite foreign keys enforce that both belong to the same cron job.
- A given rule should appear at most once in a cron job execution; enforce this in application logic.

### `RuleEvent`

Records the result for a target processed by a rule execution. `targetPath` identifies the target, `outcome` records the result, and `reason` can explain a skip or failure.

- `DELETED`: the target was deleted.
- `SKIPPED`: the target was not deleted.
- `DELETE_FAILED`: deletion was attempted but failed.
- `createdAt` records when the event was created.
- An index on `(ruleExecutionId, createdAt)` supports retrieving a rule execution's events in time order.

Processed, deleted, skipped, and failed counts can be derived by counting these event records and grouping by `outcome`; no separate metric columns are required.

## Execution flow

1. The scheduler triggers an enabled `CronJob` according to its `node-cron` expression and time zone.
2. The application creates a `CronExecution`, then processes that job's enabled rules in `position` order.
3. Each rule is recorded as a `RuleExecution`. A rule should occur only once in the cron execution.
4. The application records a `RuleEvent` for each target with the resulting outcome.
5. When the run ends, the application sets the cron execution's `finishedAt` and final `state`.

## Deletion and ordering

Related records use restrictive foreign-key behavior: deleting a job, rule, or execution that still has dependent records is prevented. The application should compact a job's rule positions after a rule is deleted or rules are reordered, so positions remain contiguous.
