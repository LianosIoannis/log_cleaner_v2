# Database schema

The Prisma schema in [`schema.prisma`](./schema.prisma) defines the configuration for scheduled log cleanup and records the results of each run. The database uses SQLite.

## Models and relationships

### `CronJob`

A scheduled cleanup job. It stores a human-readable name, a Croner expression, a time zone, and whether the job is enabled.

- A job has many `CleanupRule` records.
- A job has many `CronExecution` records.
- `createdAt` is set when the record is created; `updatedAt` is maintained on updates.

### `CleanupRule`

A cleanup operation belonging to one cron job. `position` determines its order within that job. `pattern` is a glob used to match files or directories.

The service requires absolute patterns, validates them with Picomatch, and rejects standalone leading negation, such as `!*.log`; negative extglobs such as `!(keep).log` remain valid. File discovery uses Tinyglobby with case-sensitive matching. Wildcards exclude dot-prefixed files and directories unless the pattern explicitly matches them. On Windows, backslashes in patterns are normalized to forward slashes.

- `type` is `FILE` or `DIRECTORY`.
- File rules require at least one of `maxSizeMb` or `maxAgeExpression` and cannot have a `directoryAction`. A matched file qualifies for deletion when its size exceeds `maxSizeMb` or its age since last modification exceeds `maxAgeExpression`; when both are configured, either condition is sufficient. `maxSizeMb` uses 1,048,576-byte units for files.
- Directory rules require `maxSizeMb` and `directoryAction` and cannot have a `maxAgeExpression`. The action runs only when the matched directory's size exceeds `maxSizeMb`. The size is the sum of regular file sizes, including hidden and nested files; symbolic links are not followed or counted. `EMPTY` attempts to remove all immediate entries, recursively removing directories. `DELETE_OLDEST` attempts to remove immediate entries in last-modified order, including whole directories, until the measured size is at or below the limit, no entries remain, or size recalculation fails. Both actions remove symbolic links as entries without removing their targets.
- When provided, `maxSizeMb` must be positive and finite. `maxAgeExpression` is trimmed and parsed with `parse-duration` and must yield a positive, finite duration. Parsing is permissive: unrecognized parts can be ignored (for example, `1d 2weekz` parses as `1d`).
- Rules can be enabled or disabled independently of their job.
- `(cronJobId, position)` is unique, so two rules in one job cannot have the same position.
- `(id, cronJobId)` is unique to support composite relationships that ensure execution records refer to a rule belonging to the same job.

These field combinations are enforced by the cleanup rule service, not by the Prisma schema itself. Discovery disables symbolic-link following, but Tinyglobby can traverse an explicitly named symlinked directory prefix and suppress directory-read errors.

### `CronExecution`

One record for each run of a cron job. `startedAt` defaults to the creation time. `finishedAt` remains empty until the run ends. `state` tracks whether the run is `RUNNING`, `COMPLETED`, or `FAILED`.

- A cron execution belongs to one `CronJob`.
- `(id, cronJobId)` is unique and is used to ensure its rule executions belong to the same job.
- The cron execution service creates running records and finishes them as `COMPLETED` or `FAILED`, setting `finishedAt`. It rejects attempts to finish a missing or already-finished execution; it does not run cleanup rules.

### `RuleExecution`

Records one cleanup rule's participation in a cron execution, including its start and finish times.

- It references both a `CronExecution` and a `CleanupRule`.
- Composite foreign keys enforce that both belong to the same cron job.
- The initial migration creates a unique index on `(cronExecutionId, cleanupRuleId)`, limiting a rule to one execution per cron execution.
- The rule execution service starts records after checking both references belong to the same job and that the rule has not already started in that run. It finishes an unfinished record by setting `finishedAt`; missing or already-finished records are rejected.

### `RuleEvent`

Records the result for a target processed by a rule execution. `targetPath` identifies the target, `outcome` records the result, and `reason` can explain the result.

- `DELETED`: the target was deleted.
- `SKIPPED`: the target was not deleted.
- `READ_FAILED`: the target's metadata or directory contents could not be read.
- `DELETE_FAILED`: deletion was attempted but failed.
- `createdAt` records when the event was created.
- An index on `(ruleExecutionId, createdAt)` supports retrieving a rule execution's events in time order.

The run details API groups these events by `outcome` across all rules in the run and returns separate deleted, skipped, read failure, and delete failure totals. The database stores the event records and derives counts when requested.

## Execution flow

1. A Croner timer triggers each enabled `CronJob` using its expression and time zone. The scheduler checks for the latest missed run at startup and every five minutes. An enabled job can also be started manually.
2. The application creates a `CronExecution`, then processes that job's enabled rules in `position` order.
3. Each rule is recorded as a `RuleExecution`, once per cron execution.
4. After the handler returns, the worker saves one `RuleEvent` per target in database batches of up to 100. Live progress is emitted after each batch is committed.
5. When the run ends, the application sets the cron execution's `finishedAt` and final `state`.

## Deletion and ordering

Related records use restrictive foreign-key behavior: deleting a job, rule, or execution that still has dependent records is prevented.

The cleanup rule service assigns each new rule a position at the end of its job's order and normalizes positions during ordinary create, update, and delete operations. Positions cannot be set through ordinary create or update input. A separate operation swaps the positions of two distinct rules in the same job. A rule cannot be moved to another job through update.
