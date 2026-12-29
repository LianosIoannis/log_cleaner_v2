import prisma from "./db/prisma.ts";
import { waitForCronJobs } from "./runners/cron-job-runner.ts";
import { startCronScheduler } from "./scheduler/cron-scheduler.ts";
import type { WorkerMessage, WorkerRequest } from "./shared/worker-messages.ts";
import { executeCommand, operationError } from "./worker/operations.ts";

const scheduler = startCronScheduler();
const requests = new Set<Promise<void>>();
let stopping = false;

function reply(message: WorkerMessage) {
	if (process.connected) process.send?.(message, () => {});
}

async function handleRequest(request: Extract<WorkerRequest, { type: "request" }>) {
	try {
		const data = await executeCommand(request.command);
		reply({ type: "result", id: request.id, data });

		switch (request.command.action) {
			case "createJob":
			case "updateJob":
			case "deleteJob":
				(await scheduler).checkNow();
		}
	} catch (error) {
		reply({ type: "error", id: request.id, ...operationError(error) });
	}
}

async function shutdown() {
	if (stopping) return;
	stopping = true;

	try {
		const runtime = await scheduler.catch(() => undefined);
		await runtime?.stop();
		await Promise.allSettled(requests);
		await waitForCronJobs();
		await prisma.$disconnect();
	} catch (error) {
		console.error("Could not shut down the cleanup worker:", error);
		process.exitCode = 1;
	} finally {
		if (process.connected) process.disconnect?.();
	}
}

process.on("message", (message: WorkerRequest) => {
	if (message.type === "shutdown") {
		void shutdown();
	} else if (stopping) {
		reply({ type: "error", id: message.id, status: 503, message: "The cleanup worker is shutting down." });
	} else {
		const request = handleRequest(message).finally(() => {
			requests.delete(request);
		});
		requests.add(request);
	}
});
process.once("disconnect", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
	await scheduler;
	if (!stopping) reply({ type: "ready" });
} catch (error) {
	console.error("Could not start the cleanup worker:", error);
	process.exitCode = 1;
	await shutdown();
}
