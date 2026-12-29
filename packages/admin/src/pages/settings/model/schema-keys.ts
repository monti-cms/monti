import { type Collections, type FieldGroup, fieldsAt } from "./schema-edit.ts";

// 새 컬렉션 키 · 필드 키 · 분기 이름 검사. 코어(`schema-file.ts`)의 규칙에 관리자 입력 규칙(숫자만 있는 키 거절)을 더했다.

export type KeyProblem = "empty" | "characters" | "numeric" | "reserved" | "duplicate" | "unsavedRemoval" | "tooLong";
export type KeyResult = { ok: true; key: string } | { ok: false; reason: KeyProblem };

const RESERVED_COLLECTIONS = [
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
const RESERVED_FIELDS = [
	"entry_id",
	"locale",
	"status",
	"slug",
	"published_at",
	"created_at",
	"updated_at",
	"translation_seen",
	"body",
];
const TABLE_SUFFIXES = ["_data", "_rels"];
const FORBIDDEN = ['"', ".", "__"];

/** PostgreSQL 식별자 한도(UTF-8 바이트). */
const MAX_BYTES = 63;

const isTooLong = (name: string): boolean => new TextEncoder().encode(name).length > MAX_BYTES;

interface KeyRules {
	isReserved?: (key: string) => boolean;
	taken: readonly string[];
	/** 저장된 스키마에 남아 있는 이름들. 초안에서 지웠어도 저장하기 전에는 다시 쓸 수 없다. */
	saved?: readonly string[];
	/** 이 키로 만들어질 테이블 · 열 이름들. */
	created: (key: string) => readonly string[];
}

function checkKey(raw: string, { isReserved, taken, saved = [], created }: KeyRules): KeyResult {
	const key = raw.trim();
	const fail = (reason: KeyProblem): KeyResult => ({ ok: false, reason });
	if (key === "") return fail("empty");
	if (FORBIDDEN.some((part) => key.includes(part))) return fail("characters");
	// 숫자만 있는 키는 자바스크립트가 늘 맨 앞에 세워 순서를 지킬 수 없다.
	if (/^\d+$/.test(key)) return fail("numeric");
	if (isReserved?.(key)) return fail("reserved");
	if (taken.includes(key)) return fail("duplicate");
	if (saved.includes(key)) return fail("unsavedRemoval");
	if ([key, ...created(key)].some(isTooLong)) return fail("tooLong");
	return { ok: true, key };
}

/** 새 컬렉션 키를 검사한다. `saved`는 마지막으로 저장된 스키마다. */
export function validateCollectionKey(raw: string, collections: Collections, saved: Collections = {}): KeyResult {
	return checkKey(raw, {
		isReserved: (key) => RESERVED_COLLECTIONS.includes(key) || TABLE_SUFFIXES.some((suffix) => key.endsWith(suffix)),
		taken: Object.keys(collections),
		saved: Object.keys(saved),
		created: (key) => TABLE_SUFFIXES.map((suffix) => key + suffix),
	});
}

/** 새 필드 키를 검사한다. `saved`는 마지막으로 저장된 스키마다. 조건부 하위 필드는 `<필드>__<분기>__<키>` 열 이름 길이까지 본다. */
export function validateFieldKey(
	raw: string,
	collections: Collections,
	group: FieldGroup,
	saved: Collections = {},
): KeyResult {
	const prefix = group.branch === undefined ? "" : `${group.branch.replace(".", "__")}__`;
	return checkKey(raw, {
		isReserved: (key) => RESERVED_FIELDS.includes(key),
		taken: Object.keys(fieldsAt(collections, group) ?? {}),
		saved: Object.keys(fieldsAt(saved, group) ?? {}),
		created: (key) => [prefix + key],
	});
}

/** 조건부 필드의 새 분기 이름을 검사한다. `subfields`는 그 분기에 함께 둘 하위 필드 키들이다. */
export function validateBranchName(
	raw: string,
	{ field, taken, subfields = [] }: { field: string; taken: readonly string[]; subfields?: readonly string[] },
): KeyResult {
	return checkKey(raw, { taken, created: (name) => subfields.map((subfield) => `${field}__${name}__${subfield}`) });
}

/** 이름에서 만든 키 제안(`Author Name` → `author_name`). 영문자가 없어 만들 수 없으면 빈 문자열이다. */
export function suggestSchemaKey(name: string): string {
	const key = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "_")
		.replace(/^_|_$/g, "");
	return /[a-z]/.test(key) ? key : "";
}
