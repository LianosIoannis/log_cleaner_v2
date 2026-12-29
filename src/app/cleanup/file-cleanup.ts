import { lstat, unlink } from "node:fs/promises";
import { normalize, parse } from "node:path";
import parseDuration from "parse-duration";
import { glob } from "tinyglobby";
import * as v from "valibot";
import { type CleanupRule, EventOutcome } from "../db/generated/prisma/browser.ts";
import { globPatternSchema } from "../shared/glob-pattern.ts";

type FileCleanupResult = {
	targetPath: string;
	outcome: EventOutcome;
	reason?: string;
};

const BYTES_IN_MB = 1024 * 1024;

function isOlderThan(ageMs: number, maxAgeMs: number): boolean {
	return ageMs > maxAgeMs;
}

function isFileLargerThan(fileSize: number, maxSize: number): boolean {
	return fileSize > maxSize;
}

async function cleanupFiles(rule: CleanupRule): Promise<FileCleanupResult[]> {
	const cleanupResults: FileCleanupResult[] = [];

	const maxSizeMb = rule.maxSizeMb || 0;
	const maxAgeMs = parseDuration(rule.maxAgeExpression || "") || 0;
	const pattern = v.parse(globPatternSchema, rule.pattern);

	const paths = await glob(pattern, {
		absolute: true,
		caseSensitiveMatch: true,
		cwd: parse(pattern).root,
		dot: false,
		expandDirectories: false,
		followSymbolicLinks: false,
		onlyFiles: true,
	});

	for (const path of paths) {
		const result = await cleanupFile(path, maxSizeMb, maxAgeMs);
		cleanupResults.push(result);
	}

	return cleanupResults;
}

async function cleanupFile(filePath: string, maxSizeMb: number, maxAgeMs: number) {
	const normalizedFilePath = normalize(filePath);

	const fileCleanupResult: FileCleanupResult = {
		targetPath: normalizedFilePath,
		outcome: EventOutcome.SKIPPED,
		reason: "File does not exceed the configured limits.",
	};

	try {
		const targetPath = normalizedFilePath;
		const stats = await lstat(targetPath);

		const fileSize = stats.size;
		const fileAgeMs = Date.now() - stats.mtimeMs;

		if (maxSizeMb > 0 && isFileLargerThan(fileSize, maxSizeMb * BYTES_IN_MB)) {
			try {
				await unlink(targetPath);

				fileCleanupResult.outcome = EventOutcome.DELETED;
				fileCleanupResult.reason = "File exceeded the configured size limit and was deleted.";
			} catch (error) {
				fileCleanupResult.outcome = EventOutcome.DELETE_FAILED;
				fileCleanupResult.reason = error instanceof Error ? error.message : String(error);
			}

			return fileCleanupResult;
		}

		if (maxAgeMs > 0 && isOlderThan(fileAgeMs, maxAgeMs)) {
			try {
				await unlink(targetPath);

				fileCleanupResult.outcome = EventOutcome.DELETED;
				fileCleanupResult.reason = "File exceeded the configured age limit and was deleted.";
			} catch (error) {
				fileCleanupResult.outcome = EventOutcome.DELETE_FAILED;
				fileCleanupResult.reason = error instanceof Error ? error.message : String(error);
			}

			return fileCleanupResult;
		}
	} catch (error) {
		fileCleanupResult.outcome = EventOutcome.READ_FAILED;
		fileCleanupResult.reason = error instanceof Error ? error.message : String(error);
	}

	return fileCleanupResult;
}

export { cleanupFiles, type FileCleanupResult };
