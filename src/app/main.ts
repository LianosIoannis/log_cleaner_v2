import prisma from "./db/prisma.ts";
import { startCronScheduler } from "./scheduler/cron-scheduler.ts";

try {
	const stopCronScheduler = await startCronScheduler();
	let stopping = false;

	async function shutdown() {
		if (stopping) return;
		stopping = true;

		try {
			await stopCronScheduler();
			await prisma.$disconnect();
		} catch (error) {
			console.error("Could not shut down the cleanup scheduler:", error);
			process.exitCode = 1;
		}
	}

	process.on("SIGINT", shutdown);
	process.on("SIGTERM", shutdown);
} catch (error) {
	console.error("Could not start the cleanup scheduler:", error);
	process.exitCode = 1;
	await prisma.$disconnect();
}
