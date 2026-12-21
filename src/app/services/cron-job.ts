import { Cron } from "croner";
import * as v from "valibot";
import prisma from "../db/prisma.ts";

const cronJobIdSchema = v.pipe(v.number(), v.integer(), v.minValue(1));

const cronJobExpressionSchema = v.pipe(
	v.string(),
	v.check((value) => Cron.validate(value).valid, "Invalid cron expression"),
);

const cronJobTimeZoneSchema = v.pipe(
	v.string(),
	v.check((value) => {
		try {
			new Intl.DateTimeFormat("en-US", { timeZone: value });
			return true;
		} catch {
			return false;
		}
	}, "Invalid timezone"),
);

const cronJobCreateSchema = v.strictObject({
	name: v.pipe(v.string(), v.nonEmpty()),
	expression: cronJobExpressionSchema,
	timeZone: v.exactOptional(cronJobTimeZoneSchema),
	enabled: v.exactOptional(v.boolean()),
});

const cronJobUpdateSchema = v.strictObject({
	id: cronJobIdSchema,
	data: v.strictObject({
		...cronJobCreateSchema.entries,
		name: v.exactOptional(cronJobCreateSchema.entries.name),
		expression: v.exactOptional(cronJobCreateSchema.entries.expression),
	}),
});

type CronJobCreateInput = v.InferInput<typeof cronJobCreateSchema>;
type CronJobUpdateInput = v.InferInput<typeof cronJobUpdateSchema>;

async function createCronJob(input: CronJobCreateInput) {
	return await prisma.cronJob.create({
		data: v.parse(cronJobCreateSchema, input),
	});
}

async function updateCronJob(input: CronJobUpdateInput) {
	const { id, data } = v.parse(cronJobUpdateSchema, input);

	return await prisma.cronJob.update({
		where: { id },
		data,
	});
}

async function deleteCronJob(id: number) {
	return await prisma.cronJob.delete({
		where: { id: v.parse(cronJobIdSchema, id) },
	});
}

export { type CronJobCreateInput, type CronJobUpdateInput, createCronJob, deleteCronJob, updateCronJob };
