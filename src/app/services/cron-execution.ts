import * as v from "valibot";
import { CronExecutionState } from "../db/generated/prisma/browser.ts";
import prisma from "../db/prisma.ts";
import { type IdNumber, idNumberSchema } from "../shared/models.ts";

const cronExecutionStateSchema = v.picklist([CronExecutionState.COMPLETED, CronExecutionState.FAILED]);

async function startCronExecution(cronJobId: IdNumber) {
	return prisma.cronExecution.create({
		data: {
			cronJobId: v.parse(idNumberSchema, cronJobId),
		},
	});
}

async function finishCronExecution(id: IdNumber, state: v.InferInput<typeof cronExecutionStateSchema>) {
	const parsedId = v.parse(idNumberSchema, id);
	const parsedState = v.parse(cronExecutionStateSchema, state);

	return prisma.$transaction(async (tx) => {
		const result = await tx.cronExecution.updateMany({
			where: {
				id: parsedId,
				state: CronExecutionState.RUNNING,
			},
			data: {
				state: parsedState,
				finishedAt: new Date(),
			},
		});

		if (result.count !== 1) {
			throw new Error("Cron execution does not exist or is already finished.");
		}

		return tx.cronExecution.findUniqueOrThrow({
			where: { id: parsedId },
		});
	});
}

export { finishCronExecution, startCronExecution };
