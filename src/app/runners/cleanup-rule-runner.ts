import { setImmediate } from "node:timers/promises";
import { cleanupDirectories } from "../cleanup/directory-cleanup.ts";
import { cleanupFiles } from "../cleanup/file-cleanup.ts";
import { type CleanupRule, RuleType } from "../db/generated/prisma/browser.ts";
import { queueDatabase } from "../db/queue.ts";
import { createRuleEvents } from "../services/rule-event.ts";
import { finishRuleExecution, startRuleExecution } from "../services/rule-execution.ts";
import type { IdNumber } from "../shared/models.ts";
import { publishProgress } from "./progress.ts";

const RULE_EVENT_BATCH_SIZE = 100;

/** Reuses the cleanup handlers and records their results for matched targets. */
async function runCleanupRule(cronExecutionId: IdNumber, rule: CleanupRule) {
	const execution = await queueDatabase(() => startRuleExecution(cronExecutionId, rule.id));
	publishProgress("rule-started", execution);

	try {
		const results = rule.type === RuleType.FILE ? await cleanupFiles(rule) : await cleanupDirectories(rule);
		const targetResults = results.filter((result) => {
			if (result.targetPath !== "") return true;
			console.warn(`Cleanup rule ${rule.id} (execution ${execution.id}): ${result.reason ?? "No target path."}`);
			return false;
		});

		for (let offset = 0; offset < targetResults.length; offset += RULE_EVENT_BATCH_SIZE) {
			const batch = targetResults
				.slice(offset, offset + RULE_EVENT_BATCH_SIZE)
				.map((result) => ({ ruleExecutionId: execution.id, ...result }));
			const events = await queueDatabase(() => createRuleEvents(batch));
			for (const event of events) {
				publishProgress("rule-event", { ...event, cronJobId: rule.cronJobId, cronExecutionId });
			}

			// Let the worker receive requests before queuing more event writes.
			await setImmediate();
		}
	} finally {
		const finished = await queueDatabase(() => finishRuleExecution(execution.id));
		publishProgress("rule-finished", finished);
	}
}

export { runCleanupRule };
