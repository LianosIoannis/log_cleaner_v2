# Log cleaner web client

## Stack and location

The standalone client in `src/client` uses Angular 22 and Signal Forms. Its lockfile pins the resolved Angular and CLI versions. The client has its own Angular workspace, package manifest, lockfile, and TypeScript configuration because Angular 22 requires TypeScript 6.0.x and the backend uses TypeScript 7. [Angular releases](https://angular.dev/reference/releases) · [Version compatibility](https://angular.dev/reference/versions) · [Signal Forms](https://angular.dev/guide/forms/signals/overview)

Use the Angular Router, `HttpClient`, and native `EventSource`. The client communicates with the [existing Hono API](../../docs/web-api.md). Prisma, job scheduling, and filesystem cleanup run in the backend.

Tailwind CSS v4 supplies the theme and layout. The selected Spartan Helm components live in `src/app/ui`, with Spartan Brain installed as a dependency. The angular component generator is only needed when adding new Helm components. [Tailwind with Angular](https://tailwindcss.com/docs/installation/framework-guides/angular) · [Spartan installation](https://spartan.ng/documentation/installation)

## Run locally

From the repository root, install the backend and client dependencies:

```powershell
npm ci
npm --prefix src/client ci
```

In one terminal, start Hono and the worker with `npm start`. In a second terminal at the repository root, run `npm --prefix src/client start` and open [http://localhost:4200](http://localhost:4200). The Angular dev server proxies `/api` to Hono at `http://127.0.0.1:3000` using `proxy.conf.json`.

Run `npm --prefix src/client test -- --watch=false` for the unit tests and `npm --prefix src/client run build` for a production build. Serve the production output with an SPA fallback for Angular routes and forward same-origin `/api` requests to Hono.

## Implementation map

| File | Responsibility |
| --- | --- |
| `src/app/app.routes.ts` | Lazy-loaded routes for jobs, job details, run history, and execution details. |
| `src/app/api.ts` | Typed REST calls and API error messages. |
| `src/app/job-form.ts` and `src/app/rule-form.ts` | Signal Forms for creating and editing jobs and rules. |
| `src/app/cron-schedule.ts` | Daily time picker, five-field cron mask, and next-run preview using Croner and the job's time zone. Full expressions remain available for advanced schedules. |
| `src/app/cron-description.ts` | Plain-English schedules from cronstrue, shown while editing and in job summaries. |
| `src/app/live-updates.ts` | One SSE connection per tab, shared connection status, and batched refresh signals. |
| `src/styles.css` | Tailwind configuration, Spartan theme, and shared layout styles. |

This file and the backend API docs are the handoff for a new Codex conversation. Use the same workspace or a checkout that includes the client files.

## Screens

| Route | Screen and actions |
| --- | --- |
| `/jobs` | List jobs with their schedule, time zone, and enabled status. Create a job, open its details, or choose **Run now**. |
| `/jobs/:jobId` | Edit the schedule and enabled state. List rules in execution order and provide add, edit, delete, **Move up**, and **Move down** controls. |
| `/runs` | Browse executions across jobs. Filter by job or status and open any run. |
| `/logs` | Browse saved target outcomes across jobs. Filter by job and outcome, search paths or reasons, and open the associated run. |
| `/jobs/:jobId/executions` | Show paginated run history with status and timestamps. Link each row to its execution details. |
| `/executions/:executionId` | Show the run status and rule summaries. Open a rule's paginated target results with outcome, path, and reason. Update the view as saved results arrive. |

Keep **Jobs**, **Runs**, and **Logs** visible while the center workspace scrolls. Wide tables scroll inside their own panels. Detail screens use breadcrumbs, and status is shown as text as well as color. Include loading, empty, and error states. Confirm deletions and explain when saved history prevents one. Use native controls, visible keyboard focus, and accessible names for rule reorder buttons.

## Signal Forms

- [x] Use writable signals for editable models and bind fields with `form()` and `FormField` from `@angular/forms/signals`. Reuse the same form for creating and editing each entity.
- [x] Build the job form with name, cron expression, time zone, and enabled state. Show the schedule with its time zone and use UTC as the default for new jobs.
- [x] Build the rule form with name, type, absolute glob, and enabled state. A file rule needs a size limit or maximum age. A directory rule needs a positive size limit and an action of **Empty** or **Delete oldest**.
- [x] When changing a saved rule's type, explicitly clear incompatible persisted options with `null` in the PATCH payload. For example, clear `directoryAction` when switching to a file rule. Omitted fields keep their saved values.
- [x] Validate simple constraints in the form for immediate feedback. Show the backend's validation messages and preserve the draft after errors. Disable repeat submissions while a save is pending.

## Implementation checklist

- [x] Scaffold the Angular workspace in `src/client` with standalone components, routing, and plain CSS.
- [x] Add an API service and typed request and response models, including paginated lists. Route browser requests through same-origin `/api`.
- [x] Build the jobs list and job editor. Connect **Run now** to the existing endpoint and navigate to the execution returned with `202`. Show the API's conflict message for a disabled or already running job.
- [x] Build the rule list and editor. Reorder adjacent rules through the existing swap endpoint and reload their saved order after a successful change.
- [x] Build the execution history and detail routes. Paginate history and target results through the API. Format timestamps consistently and show outcome labels for deleted, skipped, read failed, and delete failed.
- [x] Add one shared `EventSource` service per browser tab. Subscribe to named job, rule, and target events, refresh the visible execution history on each `ready`, and show a reconnecting state when the stream drops. Target results appear after the cleanup handler finishes processing the rule.
- [x] Verify keyboard focus and the narrow layout. Test a file rule and a directory rule with temporary paths in Chrome, including type changes, reordering, **Run now**, pagination, live updates, and reconnecting to recover saved history.
- [x] Document how to start both apps and run the Angular production build.
