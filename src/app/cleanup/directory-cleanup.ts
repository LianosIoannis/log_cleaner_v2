import { lstat, readdir, rm } from "node:fs/promises";
import { join, parse, resolve } from "node:path";
import { glob } from "tinyglobby";
import * as v from "valibot";
import { type CleanupRule, DirectoryAction, EventOutcome } from "../db/generated/prisma/browser.ts";
import { globPatternSchema } from "../shared/glob-pattern.ts";

type DirectoryCleanupResult = {
	targetPath: string;
	outcome: EventOutcome;
	reason?: string;
};

const BYTES_IN_MB = 1024 * 1024;

async function getDirectorySize(directoryPath: string): Promise<number> {
	let size = 0;

	const entries = await readdir(directoryPath, {
		withFileTypes: true,
	});

	for (const entry of entries) {
		const path = join(directoryPath, entry.name);

		if (entry.isDirectory()) {
			size += await getDirectorySize(path);
		} else if (entry.isFile()) {
			size += (await lstat(path)).size;
		}
	}

	return size;
}

async function emptyDirectory(directoryPath: string): Promise<DirectoryCleanupResult[]> {
	const directoryResults = [];

	const entries = await readdir(directoryPath, { withFileTypes: true });

	for (const entry of entries) {
		const path = join(directoryPath, entry.name);
		try {
			await rm(path, { recursive: true });
			const directoryResult: DirectoryCleanupResult = {
				targetPath: path,
				outcome: EventOutcome.DELETED,
			};
			directoryResults.push(directoryResult);
		} catch (error) {
			const directoryResult: DirectoryCleanupResult = {
				targetPath: path,
				outcome: EventOutcome.DELETE_FAILED,
				reason: `Failed to remove ${path}: ${error}`,
			};
			directoryResults.push(directoryResult);
		}
	}

	return directoryResults;
}

async function removeOldest(directoryPath: string, maxSize: number): Promise<DirectoryCleanupResult[]> {
	const directoryResults = [];

	const entries = await readdir(directoryPath, { withFileTypes: true });

	const sortedEntries = (
		await Promise.all(
			entries.map(async (entry) => ({
				entry,
				mtimeMs: (await lstat(join(directoryPath, entry.name))).mtimeMs,
			})),
		)
	)
		.sort((a, b) => a.mtimeMs - b.mtimeMs)
		.map(({ entry }) => entry);

	for (const entry of sortedEntries) {
		const path = join(directoryPath, entry.name);

		try {
			await rm(path, { recursive: true });

			directoryResults.push({
				targetPath: path,
				outcome: EventOutcome.DELETED,
			});
		} catch (error) {
			directoryResults.push({
				targetPath: path,
				outcome: EventOutcome.DELETE_FAILED,
				reason: `Failed to remove ${path}: ${error}`,
			});
		}

		try {
			const newSize = await getDirectorySize(directoryPath);

			if (newSize <= maxSize) {
				break;
			}
		} catch (error) {
			directoryResults.push({
				targetPath: directoryPath,
				outcome: EventOutcome.READ_FAILED,
				reason: `Failed to recalculate size: ${error}`,
			});

			break;
		}
	}

	return directoryResults;
}

async function cleanupDirectory(
	directoryPath: string,
	maxSize: number,
	action: DirectoryAction,
): Promise<DirectoryCleanupResult[]> {
	const targetPath = resolve(directoryPath);

	try {
		const dirSize = await getDirectorySize(targetPath);

		if (dirSize <= maxSize) {
			return [
				{
					targetPath,
					outcome: EventOutcome.SKIPPED,
					reason: "Directory did not require cleanup.",
				},
			];
		}

		switch (action) {
			case DirectoryAction.EMPTY:
				return await emptyDirectory(targetPath);

			case DirectoryAction.DELETE_OLDEST:
				return await removeOldest(targetPath, maxSize);
		}
	} catch (error) {
		return [
			{
				targetPath,
				outcome: EventOutcome.READ_FAILED,
				reason: `Failed to inspect directory: ${error}`,
			},
		];
	}
}

async function cleanupDirectories(rule: CleanupRule): Promise<DirectoryCleanupResult[]> {
	const results: DirectoryCleanupResult[] = [];

	const maxSizeMb = rule.maxSizeMb || 0;
	const dirAction = rule.directoryAction;

	if (maxSizeMb <= 0 || !dirAction) {
		return [
			{
				targetPath: "",
				outcome: EventOutcome.SKIPPED,
				reason: "Invalid maxSizeMb/directoryAction value.",
			},
		];
	}

	const pattern = v.parse(globPatternSchema, rule.pattern);

	const paths = await glob(pattern, {
		absolute: true,
		caseSensitiveMatch: true,
		cwd: parse(pattern).root,
		dot: false,
		expandDirectories: false,
		followSymbolicLinks: false,
		onlyDirectories: true,
	});

	for (const path of paths) {
		const directoryResults = await cleanupDirectory(path, maxSizeMb * BYTES_IN_MB, dirAction);
		results.push(...directoryResults);
	}

	return results;
}

export { cleanupDirectories, type DirectoryCleanupResult };
