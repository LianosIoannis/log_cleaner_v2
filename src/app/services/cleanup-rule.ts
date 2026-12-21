import picomatch from "picomatch";
import * as v from "valibot";
import { DirectoryAction, RuleType } from "../db/generated/prisma/browser.ts";
import prisma from "../db/prisma.ts";
import { type IdNumber, idNumberSchema } from "../shared/models.ts";

const globPatternSchema = v.pipe(
	v.string(),
	v.nonEmpty(),
	v.check((value) => {
		try {
			picomatch.makeRe(value, { strictBrackets: true });
			return true;
		} catch {
			return false;
		}
	}, "Invalid glob pattern"),
);

const cleanupRuleCreateSchema = v.strictObject({
	name: v.pipe(v.string(), v.nonEmpty()),
	type: v.enum(RuleType),
	pattern: globPatternSchema,
	position: v.pipe(v.number(), v.integer(), v.minValue(0)),
	maxSizeMb: v.exactOptional(v.number()),
	maxAgeExpression: v.exactOptional(v.string()),
	directoryAction: v.exactOptional(v.enum(DirectoryAction)),
	enabled: v.exactOptional(v.boolean()),
	cronJobId: idNumberSchema,
});

const cleanupRuleUpdateSchema = v.strictObject({
	id: idNumberSchema,
	data: v.strictObject({
		...cleanupRuleCreateSchema.entries,
		name: v.exactOptional(cleanupRuleCreateSchema.entries.name),
		type: v.exactOptional(cleanupRuleCreateSchema.entries.type),
		pattern: v.exactOptional(cleanupRuleCreateSchema.entries.pattern),
		position: v.exactOptional(cleanupRuleCreateSchema.entries.position),
		cronJobId: v.exactOptional(cleanupRuleCreateSchema.entries.cronJobId),
	}),
});

type CleanupRuleCreate = v.InferInput<typeof cleanupRuleCreateSchema>;
type CleanupRuleUpdate = v.InferInput<typeof cleanupRuleUpdateSchema>;

async function createCleanupRule(data: CleanupRuleCreate) {
	return prisma.cleanupRule.create({
		data: v.parse(cleanupRuleCreateSchema, data),
	});
}

async function updateCleanupRule(data: CleanupRuleUpdate) {
	const { id, data: updateData } = v.parse(cleanupRuleUpdateSchema, data);

	return prisma.cleanupRule.update({
		where: { id },
		data: updateData,
	});
}

async function deleteCleanupRule(id: IdNumber) {
	return prisma.cleanupRule.delete({
		where: { id: v.parse(idNumberSchema, id) },
	});
}

export { type CleanupRuleCreate, type CleanupRuleUpdate, createCleanupRule, deleteCleanupRule, updateCleanupRule };
