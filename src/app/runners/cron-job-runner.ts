import { Cron } from "croner";
import * as v from "valibot";
import { type CleanupRule, type CronExecution, CronExecutionState } from "../db/generated/prisma/browser.ts";
import prisma from "../db/prisma.ts";
import { queueDatabase } from "../db/queue.ts";
import { finishCronExecution, startCronExecution } from "../services/cron-execution.ts";
import { type IdNumber, idNumberSchema } from "../shared/models.ts";
import { runCleanupRule } from "./cleanup-rule-runner.ts";
import { publishProgress } from "./progress.ts";

const activeRuns = new Map<number, Promise<CronExecution>>();

async function executeRules(execution: CronExecution, rules: CleanupRule[]) {
	try {
		for (const rule of rules) {
			await runCleanupRule(execution.id, rule);
		}
	} catch (error) {
		const failed = await queueDatabase(() => finishCronExecution(execution.id, CronExecutionState.FAILED));
		publishProgress("job-finished", failed);
		throw error;
	}

	const completed = await queueDatabase(() => finishCronExecution(execution.id, CronExecutionState.COMPLETED));
	publishProgress("job-finished", completed);
	return completed;
}

/** Reserves the job and creates its execution before returning it to the caller. */
async function startCronJob(cronJobId: IdNumber, scheduled = false) {
	const id = v.parse(idNumberSchema, cronJobId);

	return queueDatabase(async () => {
		if (activeRuns.has(id)) return;
		const query = {
			where: { id },
			include: {
				cleanupRules: { where: { enabled: true }, orderBy: { position: "asc" as const } },
			},
		};
		const job = scheduled ? await prisma.cronJob.findUnique(query) : await prisma.cronJob.findUniqueOrThrow(query);
		if (!job?.enabled) return;

		if (scheduled) {
			const schedule = new Cron(job.expression, { timezone: job.timeZone });
			// Croner's search is exclusive. Include jobs due at this exact millisecond.
			const [latestSlot] = schedule.previousRuns(1, new Date(Date.now() + 1));
			if (!latestSlot || latestSlot < job.createdAt) return;
			const existing = await prisma.cronExecution.findFirst({
				where: { cronJobId: id, startedAt: { gte: latestSlot } },
				select: { id: true },
			});
			if (existing) return;
		}

		const execution = await startCronExecution(id);
		publishProgress("job-started", execution);
		const completion = executeRules(execution, job.cleanupRules).finally(() => {
			activeRuns.delete(id);
		});
		activeRuns.set(id, completion);
		void completion.catch((error) => console.error(`Cron job ${id} (execution ${execution.id}) failed:`, error));
		return { execution, completion };
	});
}

/** Runs an enabled job once and waits for its result. */
async function runCronJob(cronJobId: IdNumber) {
	const run = await startCronJob(cronJobId);
	return run?.completion;
}

async function waitForCronJobs() {
	await Promise.allSettled(activeRuns.values());
}

export { runCronJob, startCronJob, waitForCronJobs };
