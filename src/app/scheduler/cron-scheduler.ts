import { Cron } from "croner";
import type { CronJob } from "../db/generated/prisma/browser.ts";
import prisma from "../db/prisma.ts";
import { runCronJob } from "../runners/cron-job-runner.ts";

const CHECK_INTERVAL_MS = 5 * 60_000;

async function runJobIfDue(job: CronJob, schedule: Cron) {
	const [previousSlot] = schedule.previousRuns(1);
	if (!previousSlot || previousSlot < job.createdAt) return;

	const execution = await prisma.cronExecution.findFirst({
		where: {
			cronJobId: job.id,
			startedAt: { gte: previousSlot },
		},
		select: { id: true },
	});

	if (!execution) {
		await runCronJob(job.id);
	}
}

/** Checks for due jobs at startup and every five minutes. The stop function waits for active jobs. */
async function startCronScheduler() {
	const jobs = await prisma.cronJob.findMany({ where: { enabled: true } });
	const schedules = jobs.map((job) => ({
		job,
		schedule: new Cron(job.expression, { timezone: job.timeZone }),
	}));
	const activeRuns = new Map<number, Promise<void>>();

	function checkJobs() {
		for (const { job, schedule } of schedules) {
			if (activeRuns.has(job.id)) continue;

			const run = runJobIfDue(job, schedule)
				.catch((error) => {
					console.error(`Cron job ${job.id} (${job.name}) failed:`, error);
				})
				.finally(() => {
					activeRuns.delete(job.id);
				});

			activeRuns.set(job.id, run);
		}
	}

	checkJobs();
	const timer = setInterval(checkJobs, CHECK_INTERVAL_MS);

	return async function stopCronScheduler() {
		clearInterval(timer);
		await Promise.allSettled(activeRuns.values());
	};
}

export { startCronScheduler };
