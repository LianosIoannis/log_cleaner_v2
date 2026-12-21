import parseDuration from "parse-duration";
import picomatch from "picomatch";
import * as v from "valibot";
import { DirectoryAction, RuleType } from "../db/generated/prisma/browser.ts";
import prisma, { type TxClient } from "../db/prisma.ts";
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

const durationExpressionSchema = v.pipe(
	v.string(),
	v.trim(),
	v.nonEmpty(),
	v.maxLength(100),
	v.check((value) => {
		const duration = parseDuration(value);
		return duration !== null && Number.isFinite(duration) && duration > 0;
	}, "Duration must be positive and finite"),
);

const cleanupRuleBaseSchema = v.strictObject({
	name: v.pipe(v.string(), v.nonEmpty()),
	type: v.enum(RuleType),
	pattern: globPatternSchema,
	position: v.pipe(v.number(), v.integer(), v.minValue(0)),
	maxSizeMb: v.exactOptional(v.nullable(v.pipe(v.number(), v.finite(), v.gtValue(0)))),
	maxAgeExpression: v.exactOptional(v.nullable(durationExpressionSchema)),
	directoryAction: v.exactOptional(v.nullable(v.enum(DirectoryAction))),
	enabled: v.exactOptional(v.boolean()),
	cronJobId: idNumberSchema,
});

const cleanupRuleCreateSchema = v.pipe(
	cleanupRuleBaseSchema,
	v.check(
		(data) => data.type !== RuleType.FILE || data.maxSizeMb != null || data.maxAgeExpression != null,
		"File rules require maxSizeMb or maxAgeExpression",
	),
	v.check(
		(data) => data.type !== RuleType.DIRECTORY || (data.maxSizeMb != null && data.directoryAction != null),
		"Directory rules require maxSizeMb and directoryAction",
	),
);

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

async function normalizeCleanupRulePositions(tx: TxClient, cronJobId: number) {
	const rules = await tx.cleanupRule.findMany({
		where: { cronJobId },
		orderBy: { position: "asc" },
		select: {
			id: true,
			position: true,
		},
	});

	for (const [position, rule] of rules.entries()) {
		if (rule.position === position) continue;

		await tx.cleanupRule.update({
			where: { id: rule.id },
			data: { position },
		});
	}
}

async function createCleanupRule(data: CleanupRuleCreate) {
	const parsedData = v.parse(cleanupRuleCreateSchema, data);

	return await prisma.$transaction(async (tx) => {
		const created = await tx.cleanupRule.create({
			data: parsedData,
		});

		await normalizeCleanupRulePositions(tx, parsedData.cronJobId);

		return created;
	});
}

async function updateCleanupRule(input: CleanupRuleUpdate) {
	const { id, data } = v.parse(cleanupRuleUpdateSchema, input);

	return prisma.$transaction(async (tx) => {
		const existing = await tx.cleanupRule.findUniqueOrThrow({
			where: { id },
			select: {
				name: true,
				type: true,
				pattern: true,
				position: true,
				maxSizeMb: true,
				maxAgeExpression: true,
				directoryAction: true,
				enabled: true,
				cronJobId: true,
			},
		});

		v.parse(cleanupRuleCreateSchema, {
			...existing,
			...data,
		});

		const updated = await tx.cleanupRule.update({
			where: { id },
			data,
		});

		await normalizeCleanupRulePositions(tx, existing.cronJobId);

		return updated;
	});
}

async function deleteCleanupRule(id: IdNumber) {
	return prisma.$transaction(async (tx) => {
		const deleted = await tx.cleanupRule.delete({
			where: { id: v.parse(idNumberSchema, id) },
		});

		await normalizeCleanupRulePositions(tx, deleted.cronJobId);

		return deleted;
	});
}

export { type CleanupRuleCreate, type CleanupRuleUpdate, createCleanupRule, deleteCleanupRule, updateCleanupRule };
