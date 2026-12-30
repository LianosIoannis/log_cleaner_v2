# Log cleaner web API

Run `npm start` to start Hono and its cleanup worker. The API listens at `http://127.0.0.1:3000/api`. Set `PORT` to change the port and `WEB_ORIGIN` to allow a web client on a different local origin, such as `http://localhost:4200`. The current API is intended for local use and has no authentication.

The worker owns Prisma and processes database operations in FIFO order. Each service transaction stays together. The worker performs filesystem cleanup between database operations, so reads can run while cleanup is active.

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
| `GET /api/logs` | List saved target outcomes across all jobs, newest first. Filter by `jobId`, `outcome`, or `search` in the path and reason. |
| `GET /api/events` | Open the live SSE stream. |

Send request bodies as `application/json`. Paginated routes accept `page` and `limit` and return `items`, `page`, `limit`, and `hasMore`. Defaults are page 1 and 25 items. The maximum limit is 100 items.

## Live updates

Connect with `EventSource` to `/api/events`. The server sends `ready` when the stream opens, followed by `job-started`, `rule-started`, `rule-event`, `rule-finished`, and `job-finished` as records are saved. Target events arrive after the cleanup handler returns results for its rule. On every `ready`, reload the execution history you are displaying to recover updates missed during a disconnect.

Stop with Ctrl+C. The server closes its streams, and the worker stops checking for due jobs, finishes active operations, and closes SQLite.
