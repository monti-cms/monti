import { z } from "zod";
import { MontiError } from "../../engine/errors";
import type { CollectionSchema, FieldSchema, ReadContext } from "../../engine/types";
import { rejectLocale } from "../_shared/collection";
import { timestampInput, uuidInput } from "../_shared/input";
import { listOf, pageShape, searchInput } from "../_shared/list";
import { folderInput } from "./inputs";

const scalarInput = z.union([z.string(), z.number(), z.boolean()]);
const boundInput = z.union([z.string(), z.number()]);

/** 필드 하나에 거는 조건: 값 일치, 여러 값 포함, 양 끝을 포함한 구간, 비어 있음. 연산자가 하나는 있어야 한다. */
const fieldWhereInput = z
	.strictObject({
		eq: scalarInput.optional(),
		in: listOf(scalarInput).optional(),
		from: boundInput.optional(),
		to: boundInput.optional(),
		empty: z.boolean().optional(),
	})
	.refine((condition) => Object.values(condition).some((value) => value !== undefined), {
		message: "조건에 연산자가 하나는 있어야 한다",
	});

/** `entries.list`의 `where`에서 필드 하나에 거는 조건. */
export type FieldWhere = z.infer<typeof fieldWhereInput>;

export const listInput = z.object({
	collection: z.string().optional(),
	locale: z.string().optional(),
	folder_id: folderInput.optional(),
	relation: z.object({ field: z.string(), id: uuidInput }).optional(),
	fallback: z.boolean().optional(),
	draft: z.boolean().optional(),
	publication: listOf(z.enum(["draft", "published", "changed", "untranslated"])).optional(),
	search: searchInput.optional(),
	search_in: listOf(z.string()).optional(),
	where: z.record(z.string(), fieldWhereInput).optional(),
	sort: z.string().optional(),
	...pageShape,
});

/** `entries.list`의 조건. 주지 않은 조건은 거르지 않는다. */
export type ListInput = z.infer<typeof listInput>;

/** 조건이 비교하는 값의 종류: 비교할 값을 이 종류로 바꾼다. */
type ValueKind = "text" | "number" | "boolean" | "timestamp" | "uuid";

/**
 * 조건·정렬이 가리키는 값: 읽을 열과 값의 종류, 담긴 모양. `one`은 열 하나의 값, `array`는 `text[]` 열(여러 개 고르는 선택지),
 * `rels`는 `<collection>_rels`의 `path` 행들(여러 개 고르는 미디어·관계)이고 그때 `column`은 `_rels`의 대상 열이다.
 */
export interface Target {
	column: string;
	value: ValueKind;
	shape: "one" | "array" | "rels";
	path?: string;
}

/** 필드 이름으로 쓸 수 없어 접두사 없이 고르는 고정 열. `published_at`은 같은 글·언어의 발행본(`p`)에서 읽는다. */
const FIXED: Record<string, Target> = {
	slug: { column: "d.slug", value: "text", shape: "one" },
	created_at: { column: "d.created_at", value: "timestamp", shape: "one" },
	updated_at: { column: "d.updated_at", value: "timestamp", shape: "one" },
	published_at: { column: "p.published_at", value: "timestamp", shape: "one" },
};

const SCALAR_KINDS = { text: "text", number: "number", boolean: "boolean", date: "timestamp" } as const;

function badRequest(message: string): MontiError {
	return new MontiError("BAD_REQUEST", message);
}

/** 컬렉션 최상위 필드 `key`의 값. 조건부 필드는 가리킬 수 없다. */
function fieldTarget(key: string, field: FieldSchema): Target {
	const column = `d.${key}`;
	switch (field.type) {
		case "conditional":
			throw badRequest(`조건부 필드로는 거르거나 정렬할 수 없다: ${key}`);
		case "select":
			return { column, value: "text", shape: field.many === true ? "array" : "one" };
		case "media":
		case "relation": {
			if (field.many !== true) return { column, value: "uuid", shape: "one" };
			const target = field.type === "media" ? "media_id" : `${field.to}_id`;
			return { column: target, value: "uuid", shape: "rels", path: key };
		}
		default:
			return { column, value: SCALAR_KINDS[field.type], shape: "one" };
	}
}

/**
 * 키 `key`가 가리키는 값: 고정 열이거나 `scope`(입력의 `collection`) 컬렉션의 최상위 필드. 컬렉션 없이 필드를 고르거나
 * 없는 필드를 고르면 거절한다.
 */
function targetOf(scope: CollectionSchema | undefined, key: string): Target {
	if (Object.hasOwn(FIXED, key)) return FIXED[key];
	if (scope === undefined) throw badRequest(`컬렉션 필드는 \`collection\`과 함께 지정해야 한다: ${key}`);
	if (!Object.hasOwn(scope.fields, key)) throw badRequest(`컬렉션에 없는 필드다: ${key}`);
	return fieldTarget(key, scope.fields[key]);
}

/** 정렬할 값: 단건 값(글자·숫자·참거짓·날짜·하나를 고르는 선택지)만 된다. 다건·참조 필드는 거절한다. */
export function sortTargetOf(scope: CollectionSchema | undefined, key: string): Target {
	const target = targetOf(scope, key);
	if (target.shape !== "one" || target.value === "uuid") throw badRequest(`정렬할 수 없는 필드다: ${key}`);
	return target;
}

/**
 * 원문 대체(`fallback: true`)는 스키마에 있는 `locale`과 함께, 미번역 조건(`publication`의 `"untranslated"`)은 원문 대체와
 * 함께만 쓸 수 있다.
 */
export function checkFallback(ctx: ReadContext, input: ListInput): void {
	if (input.fallback === true) {
		if (input.locale === undefined) throw badRequest("원문 대체는 `locale`과 함께 지정해야 한다");
		rejectLocale(ctx, input.locale);
	} else if (input.publication?.includes("untranslated") === true) {
		throw badRequest("`untranslated`는 `fallback: true`와 함께 지정해야 한다");
	}
}

/**
 * 검색할 곳(`search_in`)을 검사한다: `"slug"`, `"body"`, `scope` 컬렉션의 최상위 `text` 필드만 된다. 본문이 없는 컬렉션의
 * `"body"`와 검색어 없는 `search_in`도 거절한다.
 */
export function checkSearchIn(scope: CollectionSchema | undefined, input: ListInput): void {
	if (input.search_in === undefined) return;
	if (input.search === undefined) throw badRequest("`search_in`은 `search`와 함께 지정해야 한다");
	for (const key of input.search_in) {
		if (key === "slug") continue;
		if (key === "body") {
			if (scope !== undefined && scope.body !== true) throw badRequest("이 컬렉션은 본문을 쓰지 않는다");
			continue;
		}
		if (scope === undefined) throw badRequest(`컬렉션 필드는 \`collection\`과 함께 지정해야 한다: ${key}`);
		if (!Object.hasOwn(scope.fields, key) || scope.fields[key].type !== "text") {
			throw badRequest(`검색할 수 없는 필드다: ${key}`);
		}
	}
}

const NORMALIZE: Record<ValueKind, z.ZodType> = {
	text: scalarInput.transform(String),
	number: z.union([z.number(), z.string().trim().min(1)]).pipe(z.coerce.number()),
	boolean: z.union([z.boolean(), z.enum(["true", "false"]).transform((value) => value === "true")]),
	timestamp: timestampInput.transform((value) => new Date(value)),
	uuid: uuidInput,
};

/** `value`를 `target`의 값 종류로 바꾼 것. 바꿀 수 없으면 거절한다. */
function normalized(target: Target, key: string, value: unknown): unknown {
	const parsed = NORMALIZE[target.value].safeParse(value);
	if (!parsed.success) throw badRequest(`필드에 맞지 않는 조건 값이다: ${key}`);
	return parsed.data;
}

/** 값을 필드 종류로 바꾼 조건. */
export interface CheckedWhere {
	target: Target;
	eq?: unknown;
	in?: unknown[];
	from?: unknown;
	to?: unknown;
	empty?: boolean;
}

/**
 * 필드 `key`의 조건 `where`를 검사해 값을 필드 종류로 바꾼다. 다건 필드의 `eq`와, 숫자·날짜·시각이 아닌 값의 `from`/`to`는
 * 거절한다.
 */
export function checkedWhere(scope: CollectionSchema | undefined, key: string, where: FieldWhere): CheckedWhere {
	const target = targetOf(scope, key);
	if (where.eq !== undefined && target.shape !== "one")
		throw badRequest(`여러 값 필드에는 \`eq\`를 쓸 수 없다: ${key}`);
	const ranged = target.value === "number" || target.value === "timestamp";
	if ((where.from !== undefined || where.to !== undefined) && !ranged) {
		throw badRequest(`숫자·날짜 필드에만 \`from\`/\`to\`를 쓸 수 있다: ${key}`);
	}
	const one = (value: unknown) => (value === undefined ? undefined : normalized(target, key, value));
	return {
		target,
		eq: one(where.eq),
		in: where.in?.map((value) => normalized(target, key, value)),
		from: one(where.from),
		to: one(where.to),
		empty: where.empty,
	};
}
