import prisma from "../db/prisma.ts";
import { queueDatabase } from "../db/queue.ts";
import { startCronJob } from "../runners/cron-job-runner.ts";

const CHECK_INTERVAL_MS = 5 * 60_000;

/** Checks the latest schedules at startup, after configuration changes, and every five minutes. */
async function startCronScheduler() {
	let stopped = false;
	const checks = new Set<Promise<void>>();

	async function checkJobs() {
		const jobs = await queueDatabase(() => prisma.cronJob.findMany({ where: { enabled: true }, select: { id: true } }));
		if (stopped) return;

		await Promise.all(
			jobs.map(({ id }) =>
				startCronJob(id, true).catch((error) => console.error(`Could not check cron job ${id}:`, error)),
			),
		);
	}

	function checkNow() {
		if (stopped) return;
		const check = checkJobs()
			.catch((error) => console.error("Could not check cron jobs:", error))
			.finally(() => {
				checks.delete(check);
			});
		checks.add(check);
	}

	await checkJobs();
	const timer = setInterval(checkNow, CHECK_INTERVAL_MS);

	return {
		checkNow,
		async stop() {
			stopped = true;
			clearInterval(timer);
			await Promise.allSettled(checks);
		},
	};
}

export { startCronScheduler };
