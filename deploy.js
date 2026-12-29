import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = import.meta.dirname;
const output = join(root, ".prod");
const client = join(root, "src", "client");
const stage = await mkdtemp(join(root, ".prod-stage-"));
const bundle = join(stage, "bundle");
let keepStage = false;

function runNode(script, args, { cwd = root, env = process.env } = {}) {
	if (!existsSync(script)) {
		throw new Error(`Build tool missing in ${cwd}. Install dependencies with npm ci first.`);
	}
	execFileSync(process.execPath, [script, ...args], { cwd, env, stdio: "inherit" });
}

function windowsLauncher(dependencyStamp) {
	return [
		"@echo off",
		"setlocal",
		'cd /d "%~dp0" || exit /b 1',
		"where node >nul 2>nul",
		"if errorlevel 1 (",
		"  echo Install Node.js 26 and reopen this launcher.",
		"  pause",
		"  exit /b 1",
		")",
		`node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major === 26 || major === 24 || (major === 22 && minor >= 12) ? 0 : 1)"`,
		"if errorlevel 1 (",
		"  echo This release requires Node.js 22.12+, 24, or 26. Node.js 26 is recommended.",
		"  pause",
		"  exit /b 1",
		")",
		`if not exist "node_modules\\.log-cleaner-${dependencyStamp}" (`,
		"  call npm.cmd ci --omit=dev --no-fund",
		"  if errorlevel 1 (",
		"    echo Could not install dependencies. Check your internet connection and npm installation.",
		"    pause",
		"    exit /b 1",
		"  )",
		`  type nul > "node_modules\\.log-cleaner-${dependencyStamp}"`,
		")",
		"node dist/server/web/production.js",
		"if errorlevel 1 (",
		"  pause",
		"  exit /b 1",
		")",
		"exit /b 0",
		"",
	].join("\r\n");
}

async function buildBundle() {
	await mkdir(bundle);
	runNode(join(root, "node_modules", "typescript", "bin", "tsc"), [
		"--project",
		"tsconfig.build.json",
		"--outDir",
		join(bundle, "dist", "server"),
	]);
	runNode(
		join(client, "node_modules", "@angular", "cli", "bin", "ng.js"),
		["build", "--configuration", "production", "--output-path", join(bundle, "dist", "client")],
		{ cwd: client },
	);

	const template = join(bundle, "database-template.db");
	const config = join(stage, "prisma.config.mjs");
	const migrationConfig = {
		schema: join(root, "prisma", "schema.prisma"),
		migrations: { path: join(root, "prisma", "migrations") },
		datasource: { url: `file:${template.replaceAll("\\", "/")}` },
	};
	await writeFile(
		config,
		`import { defineConfig } from "prisma/config";\nexport default defineConfig(${JSON.stringify(migrationConfig)});\n`,
	);
	// Enable schema-engine diagnostics for SQLite template creation on Windows.
	runNode(join(root, "node_modules", "prisma", "build", "index.js"), ["migrate", "deploy", "--config", config], {
		env: { ...process.env, RUST_LOG: "debug" },
	});
	if (!existsSync(template)) throw new Error("Prisma did not create the empty database template.");

	const { name, version, type, dependencies, allowScripts } = JSON.parse(
		await readFile(join(root, "package.json"), "utf8"),
	);
	const manifest = JSON.stringify(
		{
			name,
			version,
			private: true,
			type,
			engines: { node: "^22.12.0 || ^24.0.0 || ^26.0.0" },
			scripts: { start: "node dist/server/web/production.js" },
			dependencies,
			allowScripts,
		},
		null,
		2,
	);
	const lock = await readFile(join(root, "package-lock.json"));
	const stamp = createHash("sha256").update(manifest).update(lock).digest("hex").slice(0, 16);
	await Promise.all([
		writeFile(join(bundle, "package.json"), `${manifest}\n`),
		writeFile(join(bundle, "package-lock.json"), lock),
		writeFile(join(bundle, ".env.schema"), '# @type=string\nDATABASE_URL="file:./data/log.db"\n'),
		writeFile(join(bundle, "start.bat"), windowsLauncher(stamp)),
		copyFile(join(root, "docs", "deployment.md"), join(bundle, "README.md")),
	]);
}

/** Replaces built files and leaves runtime files, including data and local settings, in place. */
async function publishBundle() {
	if (!existsSync(output)) {
		await rename(bundle, output);
		return;
	}
	if (!(await lstat(output)).isDirectory()) throw new Error(".prod must be a regular directory.");

	const backup = join(stage, "previous");
	await mkdir(backup);
	const installed = [];
	const saved = [];
	try {
		for (const name of await readdir(bundle)) {
			const target = join(output, name);
			if (existsSync(target)) {
				await rename(target, join(backup, name));
				saved.push(name);
			}
			await rename(join(bundle, name), target);
			installed.push(name);
		}
	} catch (error) {
		try {
			for (const name of installed.reverse()) await rename(join(output, name), join(bundle, name));
			for (const name of saved.reverse()) await rename(join(backup, name), join(output, name));
		} catch (rollbackError) {
			keepStage = true;
			throw new AggregateError([error, rollbackError], `Could not restore the previous bundle. Backup: ${backup}`);
		}
		throw error;
	}
}

try {
	await buildBundle();
	await publishBundle();
	console.log(`Production bundle ready: ${output}`);
} catch (error) {
	console.error("Could not build the production bundle:", error);
	process.exitCode = 1;
} finally {
	if (!keepStage) await rm(stage, { recursive: true, force: true });
}
