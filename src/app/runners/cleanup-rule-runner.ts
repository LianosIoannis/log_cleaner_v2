import { setImmediate } from "node:timers/promises";
import { cleanupDirectories } from "../cleanup/directory-cleanup.ts";
import { cleanupFiles } from "../cleanup/file-cleanup.ts";
import { type CleanupRule, RuleType } from "../db/generated/prisma/browser.ts";
import { queueDatabase } from "../db/queue.ts";
import { createRuleEvent } from "../services/rule-event.ts";
import { finishRuleExecution, startRuleExecution } from "../services/rule-execution.ts";
import type { IdNumber } from "../shared/models.ts";
import { publishProgress } from "./progress.ts";

const EVENTS_PER_YIELD = 100;

/** Reuses the cleanup handlers and records their results for matched targets. */
async function runCleanupRule(cronExecutionId: IdNumber, rule: CleanupRule) {
	const execution = await queueDatabase(() => startRuleExecution(cronExecutionId, rule.id));
	publishProgress("rule-started", execution);

	try {
		const results = rule.type === RuleType.FILE ? await cleanupFiles(rule) : await cleanupDirectories(rule);
		let savedEvents = 0;

		for (const result of results) {
			if (result.targetPath === "") {
				console.warn(`Cleanup rule ${rule.id} (execution ${execution.id}): ${result.reason ?? "No target path."}`);
				continue;
			}

			const event = await queueDatabase(() => createRuleEvent({ ruleExecutionId: execution.id, ...result }));
			publishProgress("rule-event", { ...event, cronJobId: rule.cronJobId, cronExecutionId });

			savedEvents += 1;
			if (savedEvents % EVENTS_PER_YIELD === 0) {
				// Let the worker receive requests before queuing more event writes.
				await setImmediate();
			}
		}
	} finally {
		const finished = await queueDatabase(() => finishRuleExecution(execution.id));
		publishProgress("rule-finished", finished);
	}
}

export { runCleanupRule };
