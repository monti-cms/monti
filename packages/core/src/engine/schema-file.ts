import { z } from "zod";
import { conditionalColumn } from "../db/field-address";
import { publishedFromRevisionColumn, revisionColumn } from "../db/revision-storage";
import { COLLECTION_ICONS } from "../icons";
import { MontiError } from "./errors";
import type { FieldSchema, Schema, ValueFieldSchema } from "./types";

const fieldMeta = {
	required: z.boolean().optional(),
	label: z.string().optional(),
	description: z.string().optional(),
};

const many = z.boolean().optional();

const valueField = z.discriminatedUnion("type", [
	z.object({ ...fieldMeta, type: z.literal("text"), max: z.number().optional() }),
	z.object({ ...fieldMeta, type: z.literal("number") }),
	z.object({ ...fieldMeta, type: z.literal("boolean") }),
	z.object({ ...fieldMeta, type: z.literal("date") }),
	z.object({ ...fieldMeta, type: z.literal("select"), options: z.array(z.string()), many }),
	z.object({ ...fieldMeta, type: z.literal("media"), many }),
	z.object({ ...fieldMeta, type: z.literal("relation"), to: z.string(), many }),
]);

const conditionalField = z.object({
	...fieldMeta,
	type: z.literal("conditional"),
	options: z.record(z.string(), z.object({ fields: z.record(z.string(), valueField) })),
});

/** 스키마와 상관없이 늘 있는 `<collection>_data` 열. */
export const fixedDataColumns = [
	"entry_id",
	"locale",
	"status",
	"slug",
	"published_at",
	"created_at",
	"updated_at",
	"translation_seen",
	revisionColumn,
	publishedFromRevisionColumn,
] as const;

/** 필드(하위 필드 포함) 이름으로 쓸 수 없는 이름: 데이터 테이블의 고정 열과 본문 열 `body`. */
const reservedFieldKeys: readonly string[] = [...fixedDataColumns, "body"];

const fields = z.record(z.string(), z.discriminatedUnion("type", [...valueField.options, conditionalField]));

/** 필드 키와 조건부 필드의 하위 필드 키 모두. */
function fieldKeysOf(collectionFields: z.infer<typeof fields>): string[] {
	return Object.entries(collectionFields).flatMap(([key, field]) =>
		field.type === "conditional"
			? [key, ...Object.values(field.options).flatMap((option) => Object.keys(option.fields))]
			: [key],
	);
}

const collection = z.object({
	body: z.boolean().optional(),
	label: z.string().optional(),
	description: z.string().optional(),
	icon: z.enum(COLLECTION_ICONS).optional(),
	fields: fields.refine(
		(collectionFields) => !fieldKeysOf(collectionFields).some((key) => reservedFieldKeys.includes(key)),
		{
			message: "데이터 테이블의 고정 열 이름은 필드 이름으로 쓸 수 없습니다",
		},
	),
});

/** 컬렉션 키로 쓸 수 없는 예약어와 코어 고정 테이블 이름. */
const reservedKeys = [
	// `entry`를 가리키는 다건 관계의 대상 열이 `<collection>_rels`의 고정 열 `entry_id`와 겹친다.
	"entry",
	"templates",
	"folders",
	"media",
	"media_uses",
	"loose_files",
	"admin",
	"session",
	"api_keys",
	"migrations",
];

/** `entry`와 고정 테이블 이름을 피하고 `_data`·`_rels`로 끝나지 않는 컬렉션 키인지. */
export function isCollectionKey(key: string): boolean {
	return !reservedKeys.includes(key) && !key.includes("__") && !key.endsWith("_data") && !key.endsWith("_rels");
}

function hasCollectionKeys(collections: Record<string, unknown>): boolean {
	return Object.keys(collections).every(isCollectionKey);
}

type Collections = Record<string, z.infer<typeof collection>>;

type ConditionalField = Extract<FieldSchema, { type: "conditional" }>;

/** 조건부 필드의 하위 필드 하나: 분기 이름, 하위 필드 키, 그 값 필드와 저장 열 이름 `<field>__<option>__<subfield>`. */
interface Subfield {
	option: string;
	sub: string;
	column: string;
	field: ValueFieldSchema;
}

/** 조건부 필드 `key`의 모든 분기의 하위 필드를 저장 열 이름과 함께 펼친다. */
export function subfieldsOf(key: string, field: ConditionalField): Subfield[] {
	return Object.entries(field.options).flatMap(([option, branch]) =>
		Object.entries(branch.fields).map(([sub, subfield]) => ({
			option,
			sub,
			column: conditionalColumn(key, option, sub),
			field: subfield,
		})),
	);
}

/** 값 필드 하나와 그 열 이름 바탕: 최상위 필드는 `<field>`, 조건부 하위 필드는 `<field>__<option>__<subfield>`. */
interface NamedField {
	column: string;
	field: ValueFieldSchema;
}

/** 최상위 값 필드와 조건부 필드의 모든 하위 필드를 열 이름 바탕과 함께. */
function namedFieldsOf(collectionFields: z.infer<typeof fields>): NamedField[] {
	return Object.entries(collectionFields).flatMap(([key, field]): NamedField[] =>
		field.type !== "conditional" ? [{ column: key, field }] : subfieldsOf(key, field),
	);
}

/** 컬렉션 하나의 키: 컬렉션 키, 필드 키(하위 필드 포함), 조건부 분기 이름. */
function keysOf(key: string, collectionFields: z.infer<typeof fields>): string[] {
	const branches = Object.values(collectionFields)
		.filter((field) => field.type === "conditional")
		.flatMap((field) => Object.keys(field.options));
	return [key, ...fieldKeysOf(collectionFields), ...branches];
}

/** 키에 쓸 수 없는 문자열: SQL 식별자를 감싸는 큰따옴표, 점, 하위 필드 열 이름을 잇는 연속 밑줄. */
const forbiddenInKeys = ['"', ".", "__"];

/** 모든 컬렉션의 키가 비어 있지 않고 금지된 문자열이 없는지. */
function hasAllowedKeys(collections: Collections): boolean {
	return Object.entries(collections).every(([key, { fields: collectionFields }]) =>
		keysOf(key, collectionFields).every((name) => name !== "" && !forbiddenInKeys.some((part) => name.includes(part))),
	);
}

/** 컬렉션 하나가 만들 테이블·열 이름: `<collection>_data`, `<collection>_rels`, 값 필드 열(조건부 하위 열 포함), `<to>_id`. */
function createdNamesOf(key: string, collectionFields: z.infer<typeof fields>): string[] {
	const named = namedFieldsOf(collectionFields);
	const targets = named.flatMap(({ field }) => (field.type === "relation" ? [`${field.to}_id`] : []));
	return [`${key}_data`, `${key}_rels`, ...named.map(({ column }) => column), ...targets];
}

/** PostgreSQL 식별자 한도(UTF-8 바이트). DB는 이보다 긴 이름을 오류 없이 잘라 만든다. */
export const MAX_IDENTIFIER_BYTES = 63;

/** 모든 컬렉션의 키와 만들어질 테이블·열 이름이 식별자 한도 안인지. */
function fitsIdentifiers(collections: Collections): boolean {
	return Object.entries(collections).every(([key, { fields: collectionFields }]) =>
		[...keysOf(key, collectionFields), ...createdNamesOf(key, collectionFields)].every(
			(name) => Buffer.byteLength(name) <= MAX_IDENTIFIER_BYTES,
		),
	);
}

/** 모든 관계 필드(조건부 하위 필드 포함)의 `to`가 같은 스키마의 컬렉션인지. */
function hasRelationTargets(collections: Collections): boolean {
	return Object.values(collections).every(({ fields: collectionFields }) =>
		namedFieldsOf(collectionFields).every(
			({ field }) => field.type !== "relation" || Object.hasOwn(collections, field.to),
		),
	);
}

/** C0(U+0000~U+001F)와 DEL·C1(U+007F~U+009F) 제어 문자 코드인지. */
function isControlCode(code: number): boolean {
	return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
}

/** 언어 코드가 비어 있지 않고 공백·제어 문자·`/`·`\`가 없는지. */
function isValidLocale(code: string): boolean {
	if (code.length === 0 || /\s/.test(code) || code.includes("/") || code.includes("\\")) return false;
	return [...code].every((character) => !isControlCode(character.codePointAt(0) as number));
}

/** 언어 목록에 대소문자만 다른 중복 코드가 없는지. */
function hasUniqueLocales(locales: string[]): boolean {
	return new Set(locales.map((code) => code.toLowerCase())).size === locales.length;
}

/** 언어 목록 규칙: 1개 이상이고, 각 코드에 공백·제어 문자·`/`·`\`가 없으며, 대소문자 무시 중복이 없다. */
export const localesShape = z
	.array(
		z.string().refine(isValidLocale, {
			message: "언어 코드는 비어 있을 수 없고 공백·제어 문자·슬래시·역슬래시를 쓸 수 없습니다",
		}),
	)
	.min(1, { message: "언어 목록에는 최소 하나의 언어 코드가 있어야 합니다" })
	.refine(hasUniqueLocales, { message: "언어 목록에 대소문자만 다른 중복 코드가 있습니다" });

/** 컬렉션 목록 규칙: 정의된 8종 필드, 허용된 아이콘, 예약어·금지 기호·식별자 한도·관계 대상 검증. */
export const collectionsShape = z
	.record(z.string(), collection)
	.refine(hasCollectionKeys, {
		message: "entry, 코어 고정 테이블 이름, _data·_rels로 끝나는 이름은 컬렉션 이름으로 쓸 수 없습니다",
	})
	.refine(hasAllowedKeys, { message: "키는 비어 있을 수 없고 큰따옴표, 점, 연속 밑줄을 쓸 수 없습니다" })
	.refine(fitsIdentifiers, { message: "키나 만들어질 테이블·열 이름이 UTF-8 63바이트를 넘습니다" })
	.refine(hasRelationTargets, { message: "관계 필드의 `to`가 스키마에 없는 컬렉션입니다" });

/**
 * 사용자 스키마가 가져야 할 모양: 언어 목록이 올바르고, 필드는 정의된 8종이며, 컬렉션 키는 예약어가 아니고, 키에 금지된
 * 문자열이 없고, 키와 만들어질 테이블·열 이름은 식별자 한도 안이며, 관계 필드는 같은 스키마의 컬렉션을 가리킨다.
 */
const schemaShape: z.ZodType<Schema> = z.object({
	locales: localesShape,
	collections: collectionsShape,
});

/** `schemaShape`로 검사해 모르는 키를 뺀 스키마를 돌려준다. 올바르지 않으면 `BAD_REQUEST`로 거절한다. */
export function validSchema(value: Schema): Schema {
	const result = schemaShape.safeParse(value);
	if (!result.success) {
		throw new MontiError(
			"BAD_REQUEST",
			`스키마가 올바르지 않다: ${z.prettifyError(result.error)}`,
			result.error.issues,
		);
	}
	return result.data;
}

/** 스키마를 모듈의 기본 내보내기로 쓴 `monti.schema.ts`의 글자. */
export function schemaText(schema: Schema): string {
	return `export default ${JSON.stringify(schema, null, "\t")};\n`;
}
