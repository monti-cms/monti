import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { MontiError } from "../../engine/errors";
import { defineRead, defineWrite } from "../../engine/operation";
import { collectionsShape, localesShape } from "../../engine/schema-file";
import type { CollectionSchema, ReadContext, Schema, WriteContext } from "../../engine/types";
import { removeDroppedUses, removeRelsPaths } from "./rels-paths";
import { syncSchemaTables } from "./sync-tables";

type ExpectedSchema =
	| { locales: string[]; collections?: Record<string, CollectionSchema> }
	| { locales?: string[]; collections: Record<string, CollectionSchema> };

type SchemaUpdateInput =
	| { locales: string[]; collections?: Record<string, CollectionSchema>; expected?: ExpectedSchema }
	| { locales?: string[]; collections: Record<string, CollectionSchema>; expected?: ExpectedSchema };

const expectedShape = z
	.object({
		locales: localesShape.optional(),
		collections: collectionsShape.optional(),
	})
	.refine((value) => value.locales !== undefined || value.collections !== undefined, {
		message: "기준 스키마에는 locales 또는 collections 중 하나 이상이 있어야 합니다",
	}) as z.ZodType<ExpectedSchema>;

const updateInput = z
	.object({
		locales: localesShape.optional(),
		collections: collectionsShape.optional(),
		expected: expectedShape.optional(),
	})
	.refine((value) => value.locales !== undefined || value.collections !== undefined, {
		message: "locales 또는 collections 중 하나 이상을 지정해야 합니다",
	}) as z.ZodType<SchemaUpdateInput>;

/** `undefined` 속성을 제거한 뒤 객체 키 순서와 무관하게 두 값이 같은지 비교한다(배열 순서는 유지). */
function sameValue(a: unknown, b: unknown): boolean {
	return isDeepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
}

/** 기준 스키마(`expected`)가 잠금 획득 직후의 현재 스키마와 다르면 `CONFLICT`로 거절한다. */
function rejectStale(expected: ExpectedSchema | undefined, current: Schema): void {
	if (expected === undefined) return;
	if (expected.locales !== undefined && !sameValue(expected.locales, current.locales)) {
		throw new MontiError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
	if (expected.collections !== undefined && !sameValue(expected.collections, current.collections)) {
		throw new MontiError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
}

/** 스키마의 사본: 받은 쪽이 고쳐도 엔진의 스키마는 그대로다. */
async function getSchema(_input: unknown, ctx: ReadContext): Promise<Schema> {
	return structuredClone(ctx.schema);
}

/**
 * 개발 서버인지 먼저 확인하고, 잠금 차례를 받은 뒤 기준 스키마(`expected`)와 최신 스키마를 비교해 부분 또는 전체 스키마를
 * 병합한다. 같은 트랜잭션 안에서 지운 다건 참조 필드의 연결 행·미디어 사용처와 지운 컬렉션의 글을 가리키는 미디어 사용처를
 * 지우고 컬렉션 테이블을 새 스키마에 맞춘다. 돌려주는 스키마는 사본이라 받은 쪽이 고쳐도 엔진의 스키마는 그대로다.
 */
async function updateSchema(input: SchemaUpdateInput, ctx: WriteContext): Promise<Schema> {
	const { previous, next } = await ctx.setSchema((current) => {
		rejectStale(input.expected, current);
		return {
			locales: input.locales ?? current.locales,
			collections: input.collections ?? current.collections,
		};
	});
	await removeRelsPaths(ctx, previous, next);
	await removeDroppedUses(ctx, next);
	await syncSchemaTables(ctx.db, next);
	return structuredClone(next);
}

/** `schema` 리소스: `update`는 개발 서버에서만 스키마를 바꾼다. */
export const schema = {
	get: defineRead({ input: z.object({}), run: getSchema }),
	update: defineWrite({ input: updateInput, run: updateSchema }),
};
