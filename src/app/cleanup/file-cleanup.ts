import { type Dirent, readdir } from "node:fs";
import { lstat, unlink } from "node:fs/promises";
import { dirname, isAbsolute, normalize, parse, resolve } from "node:path";
import parseDuration from "parse-duration";
import { convertPathToPattern, glob } from "tinyglobby";
import * as v from "valibot";
import { type CleanupRule, EventOutcome, RuleType } from "../db/generated/prisma/browser.ts";
import { globPatternSchema } from "../shared/glob-pattern.ts";

type FileCleanupResult = {
	targetPath: string;
	outcome: (typeof EventOutcome)[keyof typeof EventOutcome];
	reason?: string;
};

const BYTES_IN_MB = 1024 * 1024;

async function containsSymbolicLink(directory: string): Promise<boolean> {
	const paths: string[] = [];
	let current = resolve(directory);

	while (true) {
		paths.push(current);
		const parent = dirname(current);
		if (parent === current) break;
		current = parent;
	}

	for (const path of paths.reverse()) {
		if ((await lstat(path)).isSymbolicLink()) return true;
	}

	return false;
}

function createCheckedReaddir(errors: Error[]): typeof readdir {
	// Tinyglobby can start at a symlinked static glob prefix and suppresses crawler errors.
	return new Proxy(readdir, {
		apply(target, thisArg, args) {
			const [directory, options, callback] = args;
			if (typeof directory !== "string" || typeof callback !== "function") {
				throw new TypeError("Unexpected directory read arguments.");
			}

			void containsSymbolicLink(directory).then(
				(hasSymbolicLink) => {
					if (hasSymbolicLink) {
						callback(null, []);
						return;
					}

					Reflect.apply(target, thisArg, [
						directory,
						options,
						(error: NodeJS.ErrnoException | null, entries: Dirent[]) => {
							if (error) errors.push(error);
							callback(error, entries);
						},
					]);
				},
				(cause: unknown) => {
					const error = cause instanceof Error ? cause : new Error(String(cause));
					errors.push(error);
					callback(error, []);
				},
			);
		},
	});
}

async function cleanupFile(
	targetPath: string,
	maxSizeMb: number | null,
	maxAgeMs: number | null,
): Promise<FileCleanupResult> {
	const stats = await lstat(targetPath);

	if (stats.isSymbolicLink()) {
		return {
			targetPath,
			outcome: EventOutcome.SKIPPED,
			reason: "Symbolic links are skipped.",
		};
	}

	if (!stats.isFile()) {
		return {
			targetPath,
			outcome: EventOutcome.SKIPPED,
			reason: "Target is not a regular file.",
		};
	}

	const exceedsSize = maxSizeMb !== null && stats.size > maxSizeMb * BYTES_IN_MB;

	let exceedsAge = false;

	if (!exceedsSize && maxAgeMs !== null) {
		if (!Number.isFinite(stats.birthtimeMs) || stats.birthtimeMs <= 0) {
			throw new Error(`Creation time is unavailable for: ${targetPath}`);
		}

		exceedsAge = Date.now() - stats.birthtimeMs > maxAgeMs;
	}

	if (!exceedsSize && !exceedsAge) {
		return {
			targetPath,
			outcome: EventOutcome.SKIPPED,
			reason: "File does not exceed the configured limits.",
		};
	}

	try {
		await unlink(targetPath);
		return { targetPath, outcome: EventOutcome.DELETED };
	} catch (error) {
		return {
			targetPath,
			outcome: EventOutcome.DELETE_FAILED,
			reason: error instanceof Error ? error.message : String(error),
		};
	}
}

async function* cleanupFiles(rule: CleanupRule): AsyncGenerator<FileCleanupResult> {
	if (rule.type !== RuleType.FILE) {
		throw new Error("File cleanup requires a file rule.");
	}

	const pattern = v.parse(globPatternSchema, rule.pattern);
	const maxSizeMb = rule.maxSizeMb;
	if (maxSizeMb !== null && (!Number.isFinite(maxSizeMb) || maxSizeMb <= 0)) {
		throw new Error("The file size limit must be positive and finite.");
	}

	let maxAgeMs: number | null = null;
	if (rule.maxAgeExpression !== null) {
		maxAgeMs = parseDuration(rule.maxAgeExpression);
		if (maxAgeMs === null || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) {
			throw new Error("The file age limit must be positive and finite.");
		}
	}

	if (maxSizeMb === null && maxAgeMs === null) {
		throw new Error("A file rule requires a size or age limit.");
	}

	const errors: Error[] = [];
	const absolutePattern = isAbsolute(pattern) ? pattern : `${convertPathToPattern(process.cwd())}/${pattern}`;
	const paths = await glob(absolutePattern, {
		absolute: true,
		caseSensitiveMatch: true,
		cwd: parse(isAbsolute(pattern) ? pattern : process.cwd()).root,
		dot: false,
		expandDirectories: false,
		followSymbolicLinks: false,
		onlyFiles: true,
		fs: { readdir: createCheckedReaddir(errors) },
	});

	if (errors.length > 0) {
		throw new AggregateError(errors, "Failed to discover files for cleanup.");
	}

	for (const path of paths) {
		yield await cleanupFile(normalize(path), maxSizeMb, maxAgeMs);
	}
}

export { cleanupFiles, type FileCleanupResult };
