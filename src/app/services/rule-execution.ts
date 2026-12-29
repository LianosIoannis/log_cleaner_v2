import * as v from "valibot";
import prisma from "../db/prisma.ts";
import { type IdNumber, idNumberSchema } from "../shared/models.ts";

async function startRuleExecution(cronExecutionId: IdNumber, cleanupRuleId: IdNumber) {
	const parsedCronExecutionId = v.parse(idNumberSchema, cronExecutionId);
	const parsedCleanupRuleId = v.parse(idNumberSchema, cleanupRuleId);

	return prisma.$transaction(async (tx) => {
		const cronExecution = await tx.cronExecution.findUniqueOrThrow({
			where: { id: parsedCronExecutionId },
			select: { cronJobId: true },
		});

		const cleanupRule = await tx.cleanupRule.findUniqueOrThrow({
			where: { id: parsedCleanupRuleId },
			select: { cronJobId: true },
		});

		if (cronExecution.cronJobId !== cleanupRule.cronJobId) {
			throw new Error("The rule and execution must belong to the same cron job.");
		}

		const existing = await tx.ruleExecution.findFirst({
			where: {
				cronExecutionId: parsedCronExecutionId,
				cleanupRuleId: parsedCleanupRuleId,
			},
			select: { id: true },
		});

		if (existing) {
			throw new Error("This rule has already been started in this cron execution.");
		}

		return tx.ruleExecution.create({
			data: {
				cronJobId: cronExecution.cronJobId,
				cronExecutionId: parsedCronExecutionId,
				cleanupRuleId: parsedCleanupRuleId,
			},
		});
	});
}

async function finishRuleExecution(id: IdNumber) {
	const parsedId = v.parse(idNumberSchema, id);

	return prisma.$transaction(async (tx) => {
		const result = await tx.ruleExecution.updateMany({
			where: {
				id: parsedId,
				finishedAt: null,
			},
			data: { finishedAt: new Date() },
		});

		if (result.count !== 1) {
			throw new Error("Rule execution does not exist or is already finished.");
		}

		return tx.ruleExecution.findUniqueOrThrow({
			where: { id: parsedId },
		});
	});
}

export { finishRuleExecution, startRuleExecution };
