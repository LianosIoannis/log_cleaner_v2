# Log Cleaner on Windows

## Run on the destination PC

1. Install Node.js with npm. Node.js 26 is recommended.
2. Copy the whole `.prod` folder to a writable location on the destination PC.
3. Double-click `start.bat`. The first launch installs the locked runtime dependencies and creates `data/log.db` from the empty database template. It needs internet access to install the dependencies.
4. Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Keep the launcher window open while Log Cleaner runs. Use Ctrl+C to stop it.

The UI, HTTP API, and live updates use the same local address. If port 3000 is already in use, set `PORT` in the terminal before running `start.bat`.

The package starts with a fresh database. To transfer jobs and history, stop both instances before copying the existing `data` folder into the destination package. Disable the jobs in the SQLite copy before its first launch, then review and update absolute paths in the UI before re-enabling those jobs.

## Build or refresh the package

In the source checkout, install the root and Angular client dependencies, then run `node deploy.js` or `npm run deploy` from the repository root.

```powershell
npm ci
npm --prefix src/client ci
npm run deploy
```

The build produces `.prod` with the compiled backend, Angular browser files, dependency manifests, database template, and launcher. Stop any running copy before rebuilding its deployment folder. Rebuilding keeps the existing `.prod/data` directory. If a later release changes the database schema, apply its Prisma migrations to any database you carry over before starting that release.
