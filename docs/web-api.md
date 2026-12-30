# Log cleaner web API

Run `npm start` to start Hono and its cleanup worker. The API listens at `http://127.0.0.1:3000/api`. Set `PORT` to change the port and `WEB_ORIGIN` to allow a web client on a different local origin, such as `http://localhost:4200`. The current API is intended for local use and has no authentication.

Hono forwards commands to the cleanup worker over Node.js IPC. The worker owns Prisma and runs database operations and service transactions in FIFO order. Filesystem cleanup runs outside the database queue. Target results are saved in batches of up to 100, with opportunities for requests to enter the queue between batches.

## Routes

| Method and path | Function |
| --- | --- |
| `GET /api/jobs` | List jobs. |
| `POST /api/jobs` | Create a job. Required JSON fields are `name` and `expression`. |
| `GET /api/jobs/:id` | Read a job. |
| `PATCH /api/jobs/:id` | Update a job. Send any of `name`, `expression`, `timeZone`, and `enabled`. |
| `DELETE /api/jobs/:id` | Delete a job if no related records prevent it. |
| `POST /api/jobs/:id/run` | Start an enabled job. Returns `202` with its execution record, or `409` if disabled or already running. |
| `GET /api/jobs/:id/rules` | List a job's rules in position order. |
| `POST /api/rules` | Create a rule. Send `cronJobId`, `name`, `type`, `pattern`, and the options required for that rule type. |
| `PATCH /api/rules/:id` | Update a rule's configuration. |
| `DELETE /api/rules/:id` | Delete a rule if no execution history prevents it. |
| `POST /api/rules/swap` | Swap two rules in the same job. Send `firstRuleId` and `secondRuleId`. |
| `GET /api/jobs/:id/executions` | List a job's runs, newest first. |
| `GET /api/executions` | List runs across all jobs, newest first. Filter by `jobId` or `state`. |
| `GET /api/executions/:id` | Read a run with its rule executions, per-rule event counts, and run-wide `outcomeCounts`. |
| `GET /api/rule-executions/:id/events` | List saved target events for a rule execution. |
| `GET /api/logs` | List saved target outcomes across all jobs, newest first. Filter by `jobId` or `outcome`, or use `search` to match either the path or the reason. |
| `GET /api/events` | Open the live SSE stream. |

Send job and rule create, update, and swap bodies as `application/json`. The **Run now** endpoint takes no body. Paginated routes accept `page` and `limit` and return `items`, `page`, `limit`, and `hasMore`. Defaults are page 1 and 25 items. The maximum limit is 100 items.

## Run outcome counts

`GET /api/executions/:id` returns `outcomeCounts` with `DELETED`, `SKIPPED`, `READ_FAILED`, and `DELETE_FAILED`. Each value is the number of saved results across all rule executions for that run. All four keys are present, including when a count is zero. Per-rule totals remain available in `ruleExecutions[]._count.ruleEvents`.

## Live updates

Connect with `EventSource` to `/api/events`. The server sends `ready` when the stream opens. Progress events are `job-started`, `rule-started`, `rule-event`, `rule-finished`, and `job-finished`. Target results become available after the cleanup handler returns and its batches are committed. The stream still sends one `rule-event` per saved target. Reload visible history on `ready` to recover updates missed during a disconnect.

Stop with Ctrl+C. The server closes its streams, and the worker stops checking for due jobs, finishes active operations, and closes SQLite.
