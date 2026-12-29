import { Cron } from "croner";
import prisma from "../db/prisma.ts";
import { runCronJob } from "../runners/cron-job-runner.ts";

/** Starts schedules for currently enabled jobs and returns a function that stops and drains them. */
async function startCronScheduler() {
	const jobs = await prisma.cronJob.findMany({ where: { enabled: true } });
	const schedules: Cron[] = [];
	const activeRuns = new Set<Promise<unknown>>();

	async function stopCronScheduler() {
		for (const schedule of schedules) {
			schedule.stop();
		}

		await Promise.allSettled(activeRuns);
	}

	try {
		for (const job of jobs) {
			const schedule = new Cron(job.expression, { timezone: job.timeZone, protect: true }, async () => {
				const run = runCronJob(job.id);
				activeRuns.add(run);
				try {
					await run;
				} catch (error) {
					console.error(`Cron job ${job.id} (${job.name}) failed:`, error);
				} finally {
					activeRuns.delete(run);
				}
			});
			schedules.push(schedule);
		}
	} catch (error) {
		await stopCronScheduler();
		throw error;
	}

	return stopCronScheduler;
}

export { startCronScheduler };
