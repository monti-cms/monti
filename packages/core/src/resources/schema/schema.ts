import { z } from "zod";
import { defineRead, defineWrite } from "../../engine/operation";
import { collectionsShape, localesShape } from "../../engine/schema-file";
import type { ReadContext, Schema, WriteContext } from "../../engine/types";
import { type ExpectedSchema, rejectStale } from "./expected";
import { applySchemaUpdate } from "./sync-tables";

type SchemaUpdateInput = ExpectedSchema & { expected?: ExpectedSchema };

const schemaParts = z.object({
	locales: localesShape.optional(),
	collections: collectionsShape.optional(),
});

function hasSchemaPart(value: Partial<Schema>): boolean {
	return value.locales !== undefined || value.collections !== undefined;
}

const expectedShape = schemaParts.refine(hasSchemaPart, {
	message: "기준 스키마에는 locales 또는 collections 중 하나 이상이 있어야 합니다",
}) as z.ZodType<ExpectedSchema>;

const updateInput = schemaParts.extend({ expected: expectedShape.optional() }).refine(hasSchemaPart, {
	message: "locales 또는 collections 중 하나 이상을 지정해야 합니다",
}) as z.ZodType<SchemaUpdateInput>;

/** 스키마의 사본: 받은 쪽이 고쳐도 엔진의 스키마는 그대로다. */
async function getSchema(_input: unknown, ctx: ReadContext): Promise<Schema> {
	return structuredClone(ctx.schema);
}

/** 잠금 획득 뒤 기준 스키마를 확인하고 최신 스키마에 변경을 병합한 뒤 같은 트랜잭션에서 DB에 반영한다. */
async function updateSchema(input: SchemaUpdateInput, ctx: WriteContext): Promise<Schema> {
	const { previous, next } = await ctx.setSchema((current) => {
		rejectStale(input.expected, current);
		return {
			locales: input.locales ?? current.locales,
			collections: input.collections ?? current.collections,
		};
	});
	await applySchemaUpdate(ctx.db, previous, next);
	return structuredClone(next);
}

/** `schema` 리소스: `update`는 개발 서버에서만 스키마를 바꾼다. */
export const schema = {
	get: defineRead({ input: z.object({}), run: getSchema }),
	update: defineWrite({ input: updateInput, run: updateSchema }),
};
