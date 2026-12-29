import { lstat, unlink } from "node:fs/promises";
import parseDuration from "parse-duration";
import { type CleanupRule, EventOutcome, RuleType } from "../db/generated/prisma/browser.ts";

type FileRule = Pick<CleanupRule, "type" | "maxSizeMb" | "maxAgeExpression">;

type FileCleanupResult = {
	targetPath: string;
	outcome: (typeof EventOutcome)[keyof typeof EventOutcome];
	reason?: string;
};

async function cleanupFile(rule: FileRule, targetPath: string): Promise<FileCleanupResult> {
	if (rule.type !== RuleType.FILE) {
		throw new Error("A file cleanup operation requires a file rule.");
	}

	if (rule.maxSizeMb == null && rule.maxAgeExpression == null) {
		throw new Error("A file rule requires a size or age limit.");
	}

	if (rule.maxSizeMb != null && (!Number.isFinite(rule.maxSizeMb) || rule.maxSizeMb <= 0)) {
		throw new Error("The file size limit must be positive and finite.");
	}

	let maxAgeMs: number | null = null;

	if (rule.maxAgeExpression != null) {
		maxAgeMs = parseDuration(rule.maxAgeExpression);

		if (maxAgeMs === null || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) {
			throw new Error("The file age limit must be positive and finite.");
		}
	}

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

	const exceedsSize = rule.maxSizeMb != null && stats.size > rule.maxSizeMb * 1024 * 1024;

	let exceedsAge = false;

	if (maxAgeMs !== null) {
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

export { cleanupFile, type FileCleanupResult };
