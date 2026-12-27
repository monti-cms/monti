import type { Collection as CollectionSchema, Field, Schema } from "../../../data/types.ts";

// 설정 > 컬렉션 탭의 순수 스키마 계산·검증 규칙(코어 `schema-file.ts` 계약 + 관리자 입력 정책).

export type ValueField = Exclude<Field, { type: "conditional" }>;
export type ConditionalBranches = Record<string, { fields: Record<string, ValueField> }>;

const MAX_IDENTIFIER_BYTES = 63;
const FORBIDDEN_KEY_PARTS = ['"', ".", "__"] as const;

const RESERVED_COLLECTION_KEYS = new Set([
	"templates",
	"folders",
	"media",
	"media_uses",
	"loose_files",
	"admin",
	"session",
	"api_keys",
	"migrations",
]);

const RESERVED_FIELD_KEYS = new Set([
	"entry_id",
	"locale",
	"status",
	"slug",
	"published_at",
	"created_at",
	"updated_at",
	"translation_seen",
	"body",
]);

const encoder = new TextEncoder();

function utf8Bytes(value: string): number {
	return encoder.encode(value).length;
}

/** JS 객체가 삽입 순서와 무관하게 맨 앞 오름차순으로 정렬하는 정수 인덱스 키인지 판별한다. */
export function isIntegerIndexKey(key: string): boolean {
	if (key === "0") return true;
	if (!/^[1-9]\d*$/.test(key)) return false;
	return Number(key) < 4294967295;
}

type CollectionKeyError = "empty" | "forbidden" | "reserved" | "duplicate" | "tooLong";
type FieldKeyError = "empty" | "forbidden" | "reserved" | "integer" | "duplicate" | "tooLong";
type BranchNameError = "empty" | "forbidden" | "duplicate" | "tooLong";
type FieldOptionsError =
	| "invalidMax"
	| "emptyOptions"
	| "blankOption"
	| "duplicateOption"
	| "missingRelation"
	| "emptyBranches";

export type FieldOptionsCheckInput =
	| { type: "text"; max?: number }
	| { type: "number" | "boolean" | "date" | "media" }
	| { type: "select"; options: readonly string[] }
	| { type: "relation"; to: string }
	| { type: "conditional"; branches: readonly string[] };

/** 새 컬렉션 키를 코어 규칙(빈 값·금지 기호·예약어·접미사·중복·63바이트 한도)으로 검사한다. */
export function validateCollectionKey(
	raw: string,
	existingKeys: readonly string[],
): { ok: true; key: string } | { ok: false; reason: CollectionKeyError } {
	const key = raw.trim();
	if (key.length === 0) return { ok: false, reason: "empty" };
	if (FORBIDDEN_KEY_PARTS.some((part) => key.includes(part))) return { ok: false, reason: "forbidden" };
	if (RESERVED_COLLECTION_KEYS.has(key) || key.endsWith("_data") || key.endsWith("_rels")) {
		return { ok: false, reason: "reserved" };
	}
	if (existingKeys.includes(key)) return { ok: false, reason: "duplicate" };
	if (utf8Bytes(`${key}_data`) > MAX_IDENTIFIER_BYTES) return { ok: false, reason: "tooLong" };
	return { ok: true, key };
}

/** 새 필드 키(최상위 또는 조건부 하위)를 코어 규칙과 관리자 정수 키 정책으로 검사한다. */
export function validateFieldKey(
	raw: string,
	existingKeys: readonly string[],
	prefix = "",
): { ok: true; key: string } | { ok: false; reason: FieldKeyError } {
	const key = raw.trim();
	if (key.length === 0) return { ok: false, reason: "empty" };
	if (FORBIDDEN_KEY_PARTS.some((part) => key.includes(part))) return { ok: false, reason: "forbidden" };
	if (RESERVED_FIELD_KEYS.has(key)) return { ok: false, reason: "reserved" };
	if (isIntegerIndexKey(key)) return { ok: false, reason: "integer" };
	if (existingKeys.includes(key)) return { ok: false, reason: "duplicate" };
	if (utf8Bytes(`${prefix}${key}`) > MAX_IDENTIFIER_BYTES) return { ok: false, reason: "tooLong" };
	return { ok: true, key };
}

/** 조건부 분기 이름을 코어 규칙(빈 값·금지 기호·중복·분기명과 하위 열 합산 63바이트 한도)으로 검사한다. */
export function validateBranchName(
	raw: string,
	existingBranches: readonly string[],
	fieldKey: string,
	existingSubfieldKeys: readonly string[] = [],
): { ok: true; name: string } | { ok: false; reason: BranchNameError } {
	const name = raw.trim();
	if (name.length === 0) return { ok: false, reason: "empty" };
	if (FORBIDDEN_KEY_PARTS.some((part) => name.includes(part))) return { ok: false, reason: "forbidden" };
	if (existingBranches.includes(name)) return { ok: false, reason: "duplicate" };
	const exceedsSub = existingSubfieldKeys.some(
		(sub) => utf8Bytes(`${fieldKey}__${name}__${sub}`) > MAX_IDENTIFIER_BYTES,
	);
	if (utf8Bytes(name) > MAX_IDENTIFIER_BYTES || exceedsSub) return { ok: false, reason: "tooLong" };
	return { ok: true, name };
}

/** 필드 세부 옵션을 코어 계약(`relation.to`)과 관리자 입력 정책(`max`·선택지·분기 최소 1개)으로 검사한다. */
export function validateFieldOptions(
	input: FieldOptionsCheckInput,
	collectionKeys: readonly string[],
): { ok: true } | { ok: false; reason: FieldOptionsError } {
	if (input.type === "text") {
		if (input.max !== undefined && (!Number.isInteger(input.max) || input.max <= 0)) {
			return { ok: false, reason: "invalidMax" };
		}
		return { ok: true };
	}
	if (input.type === "select") {
		if (input.options.length === 0) return { ok: false, reason: "emptyOptions" };
		if (input.options.some((opt) => opt.trim().length === 0)) return { ok: false, reason: "blankOption" };
		const unique = new Set(input.options.map((opt) => opt.trim()));
		if (unique.size !== input.options.length) return { ok: false, reason: "duplicateOption" };
		return { ok: true };
	}
	if (input.type === "relation") {
		return collectionKeys.includes(input.to) ? { ok: true } : { ok: false, reason: "missingRelation" };
	}
	return input.branches.length > 0 ? { ok: true } : { ok: false, reason: "emptyBranches" };
}

function cloneFields<T>(fields: Record<string, T>): Record<string, T> {
	return structuredClone(fields);
}

function moveRecordKey<T>(record: Record<string, T>, key: string, delta: -1 | 1): Record<string, T> {
	const entries = Object.entries(record);
	const index = entries.findIndex(([entryKey]) => entryKey === key);
	const target = index + delta;
	const current = entries[index];
	const neighbor = entries[target];
	if (!current || !neighbor || isIntegerIndexKey(key) || isIntegerIndexKey(neighbor[0])) {
		return cloneFields(record);
	}
	const copy = [...entries];
	[copy[index], copy[target]] = [neighbor, current];
	return Object.fromEntries(copy.map(([entryKey, value]) => [entryKey, structuredClone(value)]));
}

/** 컬렉션을 추가하거나 기존 컬렉션 정의를 교체한 새 컬렉션 맵을 돌려준다. */
export function upsertCollection(
	collections: Schema["collections"],
	key: string,
	value: CollectionSchema,
): Schema["collections"] {
	return { ...structuredClone(collections), [key]: structuredClone(value) };
}

/** 지정한 컬렉션을 제외한 새 컬렉션 맵을 돌려준다. 없는 키면 사본을 그대로 돌려준다. */
export function removeCollection(collections: Schema["collections"], key: string): Schema["collections"] {
	const next = structuredClone(collections);
	delete next[key];
	return next;
}

/** 최상위 필드를 추가하거나 수정한 새 컬렉션 정의를 돌려준다. */
export function upsertField(collection: CollectionSchema, key: string, field: Field): CollectionSchema {
	const next = structuredClone(collection);
	next.fields[key] = structuredClone(field);
	return next;
}

/** 최상위 필드의 순서를 한 칸 옮긴 새 컬렉션 정의를 돌려준다. 범위 밖이거나 정수 인덱스 키면 사본을 돌려준다. */
export function moveField(collection: CollectionSchema, key: string, delta: -1 | 1): CollectionSchema {
	const next = structuredClone(collection);
	next.fields = moveRecordKey(next.fields, key, delta);
	return next;
}

/** 최상위 필드를 제외한 새 컬렉션 정의를 돌려준다. */
export function removeField(collection: CollectionSchema, key: string): CollectionSchema {
	const next = structuredClone(collection);
	delete next.fields[key];
	return next;
}

function findBranch(collection: CollectionSchema, fieldKey: string, branch: string) {
	const target = collection.fields[fieldKey];
	if (target?.type !== "conditional" || !Object.hasOwn(target.options, branch)) return undefined;
	return target.options[branch];
}

/** 조건부 분기에 하위 필드를 추가하거나 수정한 새 컬렉션 정의를 돌려준다. */
export function upsertConditionalSubfield(
	collection: CollectionSchema,
	fieldKey: string,
	branch: string,
	subKey: string,
	subfield: ValueField,
): CollectionSchema {
	const next = structuredClone(collection);
	const branchSpec = findBranch(next, fieldKey, branch);
	if (!branchSpec) return next;
	branchSpec.fields[subKey] = structuredClone(subfield);
	return next;
}

/** 조건부 분기의 하위 필드 순서를 한 칸 옮긴 새 컬렉션 정의를 돌려준다. */
export function moveConditionalSubfield(
	collection: CollectionSchema,
	fieldKey: string,
	branch: string,
	subKey: string,
	delta: -1 | 1,
): CollectionSchema {
	const next = structuredClone(collection);
	const branchSpec = findBranch(next, fieldKey, branch);
	if (!branchSpec) return next;
	branchSpec.fields = moveRecordKey(branchSpec.fields, subKey, delta);
	return next;
}

/** 조건부 분기에서 하위 필드를 제외한 새 컬렉션 정의를 돌려준다. */
export function removeConditionalSubfield(
	collection: CollectionSchema,
	fieldKey: string,
	branch: string,
	subKey: string,
): CollectionSchema {
	const next = structuredClone(collection);
	const branchSpec = findBranch(next, fieldKey, branch);
	if (!branchSpec) return next;
	delete branchSpec.fields[subKey];
	return next;
}

/** 조건부 필드의 분기 목록을 새 이름 배열에 맞춰 정리한다(유지되는 분기의 하위 필드는 보존한다). */
export function syncConditionalBranches(
	existing: ConditionalBranches,
	nextNames: readonly string[],
): ConditionalBranches {
	const next: ConditionalBranches = {};
	for (const name of nextNames) {
		const kept = Object.hasOwn(existing, name) ? existing[name] : undefined;
		next[name] = kept ? structuredClone(kept) : { fields: {} };
	}
	return next;
}

function fieldReferencesTarget(field: Field, targetKey: string): boolean {
	if (field.type === "relation") return field.to === targetKey;
	if (field.type !== "conditional") return false;
	return Object.values(field.options).some((branch) =>
		Object.values(branch.fields).some((sub) => sub.type === "relation" && sub.to === targetKey),
	);
}

/** `targetKey` 컬렉션을 관계 필드(조건부 하위 관계 포함)로 참조하는 다른 컬렉션 키 목록을 돌려준다(자기 참조 제외). */
export function findCollectionReferences(collections: Schema["collections"], targetKey: string): string[] {
	return Object.entries(collections)
		.filter(
			([key, col]) =>
				key !== targetKey && Object.values(col.fields).some((field) => fieldReferencesTarget(field, targetKey)),
		)
		.map(([key]) => key);
}
