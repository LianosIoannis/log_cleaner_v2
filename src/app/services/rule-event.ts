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

async function createRuleEvent(input: RuleEventCreate) {
	return prisma.ruleEvent.create({
		data: v.parse(ruleEventCreateSchema, input),
	});
}

export { createRuleEvent, type RuleEventCreate };
