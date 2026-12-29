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
	v.check(
		(data) => data.type !== RuleType.FILE || data.directoryAction == null,
		"File rules cannot have a directoryAction",
	),
	v.check(
		(data) => data.type !== RuleType.DIRECTORY || data.maxAgeExpression == null,
		"Directory rules cannot have a maxAgeExpression",
	),
);

const cleanupRuleUpdateSchema = v.strictObject({
	id: idNumberSchema,
	data: v.omit(
		v.strictObject({
			...cleanupRuleCreateSchema.entries,
			name: v.exactOptional(cleanupRuleCreateSchema.entries.name),
			type: v.exactOptional(cleanupRuleCreateSchema.entries.type),
			pattern: v.exactOptional(cleanupRuleCreateSchema.entries.pattern),
		}),
		["cronJobId"],
	),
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
		const maxPosition = await tx.cleanupRule.aggregate({
			where: { cronJobId: parsedData.cronJobId },
			_max: { position: true },
		});

		const newPosition = (maxPosition?._max?.position ?? -1) + 1;

		const created = await tx.cleanupRule.create({
			data: {
				...parsedData,
				position: newPosition,
			},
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

async function swapCleanupRulePositions(firstRuleId: IdNumber, secondRuleId: IdNumber) {
	const parsedFirstRuleId = v.parse(idNumberSchema, firstRuleId);
	const parsedSecondRuleId = v.parse(idNumberSchema, secondRuleId);

	if (parsedFirstRuleId === parsedSecondRuleId) {
		throw new Error("Cannot swap the same rule.");
	}

	return prisma.$transaction(async (tx) => {
		const firstRule = await tx.cleanupRule.findUniqueOrThrow({
			where: { id: parsedFirstRuleId },
			select: { id: true, position: true, cronJobId: true },
		});

		const secondRule = await tx.cleanupRule.findUniqueOrThrow({
			where: { id: parsedSecondRuleId },
			select: { id: true, position: true, cronJobId: true },
		});

		if (firstRule.cronJobId !== secondRule.cronJobId) {
			throw new Error("Both rules must belong to the same cron job.");
		}

		const { _max } = await tx.cleanupRule.aggregate({
			where: { cronJobId: firstRule.cronJobId },
			_max: { position: true },
		});

		if (_max.position === null) {
			throw new Error("Cannot allocate a temporary position.");
		}

		const temporaryPosition = _max.position + 1;

		await tx.cleanupRule.update({
			where: { id: firstRule.id },
			data: { position: temporaryPosition },
		});

		await tx.cleanupRule.update({
			where: { id: secondRule.id },
			data: { position: firstRule.position },
		});

		await tx.cleanupRule.update({
			where: { id: firstRule.id },
			data: { position: secondRule.position },
		});
	});
}

export {
	type CleanupRuleCreate,
	type CleanupRuleUpdate,
	createCleanupRule,
	deleteCleanupRule,
	swapCleanupRulePositions,
	updateCleanupRule,
};
