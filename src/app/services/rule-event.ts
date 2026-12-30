import * as v from "valibot";
import { EventOutcome } from "../db/generated/prisma/browser.ts";
import prisma from "../db/prisma.ts";
import { idNumberSchema } from "../shared/models.ts";

const ruleEventCreateSchema = v.strictObject({
	ruleExecutionId: idNumberSchema,
	outcome: v.enum(EventOutcome),
	targetPath: v.pipe(v.string(), v.nonEmpty()),
	reason: v.exactOptional(v.nullable(v.string())),
});

type RuleEventCreate = v.InferInput<typeof ruleEventCreateSchema>;

async function createRuleEvents(inputs: RuleEventCreate[]) {
	const data = inputs.map((input) => {
		const event = v.parse(ruleEventCreateSchema, input);
		return { ...event, reason: event.reason ?? null };
	});

	const events = await prisma.ruleEvent.createManyAndReturn({ data });
	return events.sort((first, second) => first.id - second.id);
}

export { createRuleEvents };
