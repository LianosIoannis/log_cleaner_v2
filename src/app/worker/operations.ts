import * as v from "valibot";
import { CronExecutionState, EventOutcome } from "../db/generated/prisma/browser.ts";
import { Prisma } from "../db/generated/prisma/client.ts";
import prisma from "../db/prisma.ts";
import { queueDatabase } from "../db/queue.ts";
import { startCronJob } from "../runners/cron-job-runner.ts";
import {
	createCleanupRule,
	deleteCleanupRule,
	swapCleanupRulePositions,
	updateCleanupRule,
} from "../services/cleanup-rule.ts";
import { createCronJob, deleteCronJob, updateCronJob } from "../services/cron-job.ts";
import { idNumberSchema } from "../shared/models.ts";
import type { Page, WorkerCommand } from "../shared/worker-messages.ts";

class OperationError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

const swapSchema = v.strictObject({ firstRuleId: idNumberSchema, secondRuleId: idNumberSchema });
const searchSchema = v.pipe(v.string(), v.trim(), v.maxLength(300));

function pageQuery({ page, limit }: Page) {
	return { skip: (page - 1) * limit, take: limit + 1 };
}

function pageOf<T>(records: T[], { page, limit }: Page) {
	return { items: records.slice(0, limit), page, limit, hasMore: records.length > limit };
}

async function executeDatabaseCommand(command: Exclude<WorkerCommand, { action: "runJob" }>) {
	switch (command.action) {
		case "listJobs":
			return prisma.cronJob.findMany({ orderBy: { id: "asc" } });
		case "getJob":
			return prisma.cronJob.findUniqueOrThrow({ where: { id: command.id } });
		case "createJob":
			return createCronJob(command.body);
		case "updateJob":
			return updateCronJob({ id: command.id, data: command.body });
		case "deleteJob":
			return deleteCronJob(command.id);
		case "listRules": {
			const job = await prisma.cronJob.findUniqueOrThrow({
				where: { id: command.id },
				select: { cleanupRules: { orderBy: { position: "asc" } } },
			});
			return job.cleanupRules;
		}
		case "createRule":
			return createCleanupRule(command.body);
		case "updateRule":
			return updateCleanupRule({ id: command.id, data: command.body });
		case "deleteRule":
			return deleteCleanupRule(command.id);
		case "swapRules": {
			const { firstRuleId, secondRuleId } = v.parse(swapSchema, command.body);
			if (firstRuleId === secondRuleId) throw new OperationError(400, "Cannot swap the same rule.");
			const rules = await prisma.cleanupRule.findMany({
				where: { id: { in: [firstRuleId, secondRuleId] } },
				select: { cronJobId: true },
			});
			const [first, second] = rules;
			if (!first || !second) throw new OperationError(404, "Cleanup rule not found.");
			if (first.cronJobId !== second.cronJobId)
				throw new OperationError(409, "Both rules must belong to the same cron job.");
			await swapCleanupRulePositions(firstRuleId, secondRuleId);
			return { swapped: true };
		}
		case "listExecutions": {
			const job = await prisma.cronJob.findUniqueOrThrow({
				where: { id: command.id },
				select: {
					cronExecutions: {
						orderBy: { id: "desc" },
						...pageQuery(command.pagination),
					},
				},
			});
			return pageOf(job.cronExecutions, command.pagination);
		}
		case "listRuns": {
			const { jobId, state, pagination } = command;
			const results = await prisma.cronExecution.findMany({
				where: {
					...(jobId !== undefined && { cronJobId: jobId }),
					...(state !== undefined && { state: v.parse(v.enum(CronExecutionState), state) }),
				},
				include: { cronJob: { select: { id: true, name: true } } },
				orderBy: { id: "desc" },
				...pageQuery(pagination),
			});
			return pageOf(results, pagination);
		}
		case "getExecution": {
			const execution = await prisma.cronExecution.findUniqueOrThrow({
				where: { id: command.id },
				include: { ruleExecutions: { orderBy: { id: "asc" }, include: { _count: { select: { ruleEvents: true } } } } },
			});
			const outcomes = await prisma.ruleEvent.groupBy({
				by: ["outcome"],
				where: { ruleExecution: { cronExecutionId: execution.id } },
				_count: { _all: true },
			});
			const outcomeCounts = { DELETED: 0, SKIPPED: 0, READ_FAILED: 0, DELETE_FAILED: 0 };
			for (const { outcome, _count } of outcomes) {
				outcomeCounts[outcome] = _count._all;
			}
			return { ...execution, outcomeCounts };
		}
		case "listEvents": {
			const execution = await prisma.ruleExecution.findUniqueOrThrow({
				where: { id: command.id },
				select: {
					ruleEvents: {
						orderBy: { id: "asc" },
						...pageQuery(command.pagination),
					},
				},
			});
			return pageOf(execution.ruleEvents, command.pagination);
		}
		case "listLogs": {
			const { jobId, outcome, pagination } = command;
			const search = command.search === undefined ? "" : v.parse(searchSchema, command.search);
			const results = await prisma.ruleEvent.findMany({
				where: {
					...(jobId !== undefined && { ruleExecution: { cronJobId: jobId } }),
					...(outcome !== undefined && { outcome: v.parse(v.enum(EventOutcome), outcome) }),
					...(search && { OR: [{ targetPath: { contains: search } }, { reason: { contains: search } }] }),
				},
				include: {
					ruleExecution: {
						select: {
							cronExecutionId: true,
							cleanupRule: { select: { name: true } },
							cronExecution: { select: { cronJob: { select: { id: true, name: true } } } },
						},
					},
				},
				orderBy: { id: "desc" },
				...pageQuery(pagination),
			});
			const page = pageOf(results, pagination);
			return {
				...page,
				items: page.items.map(({ ruleExecution, ...event }) => ({
					...event,
					executionId: ruleExecution.cronExecutionId,
					job: ruleExecution.cronExecution.cronJob,
					ruleName: ruleExecution.cleanupRule.name,
				})),
			};
		}
	}
}

async function executeCommand(command: WorkerCommand) {
	if (command.action === "runJob") {
		const run = await startCronJob(command.id);
		if (!run) throw new OperationError(409, "The job is disabled or already running.");
		return run.execution;
	}

	return queueDatabase(() => executeDatabaseCommand(command));
}

function operationError(error: unknown) {
	if (error instanceof OperationError) return { status: error.status, message: error.message };
	if (v.isValiError(error)) {
		return { status: 400, message: v.summarize(error.issues) };
	}
	if (error instanceof Prisma.PrismaClientKnownRequestError) {
		if (error.code === "P2025") return { status: 404, message: "Record not found." };
		if (error.code === "P2002" || error.code === "P2003") {
			return { status: 409, message: "The operation conflicts with related records." };
		}
	}
	console.error("Worker request failed:", error);
	return { status: 500, message: "The worker could not complete the request." };
}

export { executeCommand, operationError };
