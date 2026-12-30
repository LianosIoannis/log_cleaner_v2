# Application flow

Run `npm start` to start the [Hono API](web-api.md) and its cleanup worker. The worker owns the scheduler, filesystem cleanup, and SQLite access.

## Starting a run

Croner sets a timer for each enabled job in its time zone. The worker also checks for missed runs at startup, every five minutes, and after the API creates, updates, or deletes a job. These checks refresh the timers when schedules change. Both timers and fallback checks use the same job-start logic and consider the latest scheduled time. The worker starts the job if that time is on or after the job's creation, no execution started since then, and the job is free to run. Manual and failed executions count toward the schedule.

**Run now** starts an enabled job immediately if it has no active run. The API returns the initial `RUNNING` execution while cleanup continues. During a run, the worker applies the enabled rules in position order.

## Recording results

1. The worker creates a `RuleExecution` and calls the file or directory cleanup handler. File rules delete matches that exceed the size or modification-age limit. Directory rules act when a match exceeds the size limit and either empty the directory or remove the oldest immediate entries.
2. The handler returns target results. The worker saves one `RuleEvent` per result with `DELETED`, `SKIPPED`, `READ_FAILED`, or `DELETE_FAILED`. It submits separate SQLite batches of up to 100 results to the FIFO database queue and gives incoming requests a turn between batches.
3. After each batch is saved, the worker sends the saved target events to Hono over IPC. Hono forwards them over Server-Sent Events. The browser refreshes run details and target results through the HTTP API.
4. The worker sets the rule's finish time. A run becomes `COMPLETED` when all its rules finish. If a rule throws, the run becomes `FAILED`. Individual read and deletion failures are recorded as target outcomes.

```mermaid
flowchart LR
    ui["Angular UI"] -->|"HTTP requests"| web["Hono server"]
    web -->|"IPC commands"| worker["Cleanup worker"]
    worker -->|"FIFO database operations"| sqlite[("SQLite")]
    worker -->|"Match, inspect, and delete"| files["Filesystem"]
    worker -->|"IPC responses and saved progress"| web
    web -->|"HTTP responses and SSE"| ui
```

The run details API groups all saved events for the run by outcome. The UI shows those totals separately from the paginated results for an individual rule.

The cleanup rule service compacts rule positions during ordinary create, update, and delete operations. Reordering swaps two positions. SQLite prevents deletion while dependent records still reference a job or rule.
