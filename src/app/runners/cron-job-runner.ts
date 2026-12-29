import * as v from "valibot";
import { CronExecutionState } from "../db/generated/prisma/browser.ts";
import prisma from "../db/prisma.ts";
import { finishCronExecution, startCronExecution } from "../services/cron-execution.ts";
import { type IdNumber, idNumberSchema } from "../shared/models.ts";
import { runCleanupRule } from "./cleanup-rule-runner.ts";

/** Runs an enabled job once. A disabled job returns without creating an execution. */
async function runCronJob(cronJobId: IdNumber) {
	const job = await prisma.cronJob.findUniqueOrThrow({
		where: { id: v.parse(idNumberSchema, cronJobId) },
		include: {
			cleanupRules: {
				where: { enabled: true },
				orderBy: { position: "asc" },
			},
		},
	});

	if (!job.enabled) return;

	const execution = await startCronExecution(job.id);
	try {
		for (const rule of job.cleanupRules) {
			await runCleanupRule(execution.id, rule);
		}
	} catch (error) {
		await finishCronExecution(execution.id, CronExecutionState.FAILED);
		throw error;
	}

	return finishCronExecution(execution.id, CronExecutionState.COMPLETED);
}

export { runCronJob };
