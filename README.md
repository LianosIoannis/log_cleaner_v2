# Log Cleaner

Log Cleaner is a local web app for deleting old or oversized logs. A job defines when cleanup runs. Its ordered rules define which files or directories to clean and what to do with them. Jobs can also run on demand.

- **Files** match an absolute path or glob. A file is deleted when it exceeds the configured size limit or maximum age since its last modification. If both limits are set, either one can trigger deletion.
- **Directories** are checked against a size limit. If a directory exceeds it, the rule can empty it or delete its oldest immediate entries until it fits.
- **Runs** shows execution history and live totals for deleted, skipped, read failures, and delete failures. **Logs** shows the individual saved results.

## Run from source

Install Node.js 26 with npm. From the repository root, install both sets of dependencies.

```powershell
npm ci
npm --prefix src/client ci
```

Start the backend in one terminal and the Angular development server in another.

```powershell
npm start
```

```powershell
npm --prefix src/client start
```

Open [http://localhost:4200](http://localhost:4200). Angular proxies `/api` to the backend at `http://127.0.0.1:3000`. The source checkout defaults to SQLite at `data/log.db` through `DATABASE_URL`. Croner triggers enabled jobs at their scheduled times. The worker also checks for missed runs at startup and every five minutes, so review enabled jobs in any database you bring over before starting it.

## Create and run a job

1. Open **Jobs → New job** and save a name and schedule.
2. Click the job name, then choose **Cleanup rules → Add rule**. For a file rule, an absolute glob such as `C:/logs/**/*.txt` matches text files in the logs directory and its subdirectories.
3. Set a limit, review the path, and save the rule. Use a disposable folder for your first test because **Run now** performs real deletions.
4. Choose **Run now** and open the execution to see its outcome totals and per-rule results.

## Package for Windows

Run `npm run deploy` from the repository root after installing both sets of dependencies. The build creates `.prod`. Launch `.prod/start.bat` and open [http://127.0.0.1:3000](http://127.0.0.1:3000). Rebuild the package after source changes. The build preserves an existing `.prod/data` directory.

## How it fits together

Angular loads data through Hono. Hono forwards requests to one Node.js cleanup worker over IPC. The worker runs the scheduler and cleanup rules, owns the SQLite connection through Prisma, and saves target results in batches. Hono forwards progress to the browser over Server-Sent Events, and the UI fetches the latest saved data.

- [Application flow](docs/application-flow.md)
- [Backend modules](docs/classes.md)
- [Web API and live events](docs/web-api.md)
- [Database schema and rule behavior](prisma/schema.md)
- [Angular client](src/client/client.md)
- [Windows deployment](docs/deployment.md)
