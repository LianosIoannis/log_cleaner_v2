import * as v from "valibot";

export const idNumberSchema = v.pipe(v.number(), v.integer(), v.minValue(1));

export type IdNumber = v.InferInput<typeof idNumberSchema>;
