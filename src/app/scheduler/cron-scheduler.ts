import { Cron } from "croner";
import prisma from "../db/prisma.ts";
import { queueDatabase } from "../db/queue.ts";
import { startCronJob } from "../runners/cron-job-runner.ts";

const CHECK_INTERVAL_MS = 5 * 60_000;

/** Schedules enabled jobs with Croner and checks for missed runs at startup and on an interval. */
async function startCronScheduler() {
	let stopped = false;
	const schedules = new Map<number, { expression: string; timeZone: string; timer: Cron }>();
	const checks = new Set<Promise<void>>();

	function trackCheck(check: Promise<void>) {
		const pending = check.finally(() => {
			checks.delete(pending);
		});
		checks.add(pending);
		return pending;
	}

	async function checkJob(id: number) {
		try {
			await startCronJob(id, true);
		} catch (error) {
			console.error(`Could not check cron job ${id}:`, error);
		}
	}

	async function checkJobs() {
		const jobs = await queueDatabase(() =>
			prisma.cronJob.findMany({
				where: { enabled: true },
				select: { id: true, expression: true, timeZone: true },
			}),
		);
		if (stopped) return;

		const enabledJobs = new Map(jobs.map((job) => [job.id, job]));
		for (const [id, schedule] of schedules) {
			const job = enabledJobs.get(id);
			if (job?.expression === schedule.expression && job.timeZone === schedule.timeZone) continue;
			schedule.timer.stop();
			schedules.delete(id);
		}

		for (const { id, expression, timeZone } of jobs) {
			if (schedules.has(id)) continue;
			try {
				const timer = new Cron(expression, { timezone: timeZone, protect: true }, () => {
					if (stopped) return;
					return trackCheck(checkJob(id));
				});
				schedules.set(id, { expression, timeZone, timer });
			} catch (error) {
				console.error(`Could not schedule cron job ${id}:`, error);
			}
		}

		await Promise.all(jobs.map(({ id }) => checkJob(id)));
	}

	function checkNow() {
		if (stopped) return;
		void trackCheck(checkJobs().catch((error) => console.error("Could not check cron jobs:", error)));
	}

	await checkJobs();
	const fallbackTimer = setInterval(checkNow, CHECK_INTERVAL_MS);
	return {
		checkNow,
		async stop() {
			stopped = true;
			clearInterval(fallbackTimer);
			for (const { timer } of schedules.values()) timer.stop();
			schedules.clear();
			await Promise.allSettled(checks);
		},
	};
}

export { startCronScheduler };
