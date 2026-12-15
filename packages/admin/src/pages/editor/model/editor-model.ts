import type { Collection, Doc, Entry, Field } from "../../../data/types.ts";
import { collectBlockTexts } from "../../../entities/entry/model/blocks.ts";

/** 편집 화면이 쥐고 있는 작업본 스냅샷. */
export interface EditorDraft {
	slug: string | null;
	folder_id: string | null;
	fields: Record<string, unknown>;
	body?: Doc;
}

/** 충돌 비교에서 달라진 항목 하나. */
interface ConflictFieldDiff {
	key: string;
	mine: unknown;
	latest: unknown;
}

/** 내 수정본과 최신본의 비교 결과. */
export interface ConflictDiff {
	slugChanged: boolean;
	mineSlug: string | null;
	latestSlug: string | null;
	fields: ConflictFieldDiff[];
	bodyChanged: boolean;
	mineBodyLines: string[];
	latestBodyLines: string[];
}

/** 조건부 필드 값 모양(`core` `ConditionalValue`와 동일). */
export interface ConditionalFieldValue {
	option: string;
	fields: Record<string, unknown>;
}

/** core `SAFE_HREF`와 동일한 허용 스킴: `http:`·`https:`·`mailto:`, `/` 단일 상대 경로, `#` 조각. */
const SAFE_HREF = /^(?:https?:|mailto:|#|\/(?![/\\]))/i;

/** 주소를 다듬지 않고 적힌 그대로 검사한다. 빈 값·위험 스킴·앞쪽 공백·제어 문자는 거절한다. */
export function isSafeUrl(url: string): boolean {
	return SAFE_HREF.test(url) && [...url].every((char) => char > "\u001f" && char !== "\u007f");
}

/** 저장해도 되는 모양으로 앞뒤 공백을 뺀 링크 주소. 글이 아니거나 위험하면 `null`이다. */
export function safeHref(raw: unknown): string | null {
	const href = typeof raw === "string" ? raw.trim() : "";
	return isSafeUrl(href) ? href : null;
}

/** 입력한 링크 주소가 안전한지 앞뒤 공백을 빼고 검사한다. */
export function isSafeHref(raw: string): boolean {
	return safeHref(raw) !== null;
}

/** 발행 검증에서 비어 있는 값인지 판정한다. 숫자 `0`과 불리언 `false`는 채워진 값이다. */
function isEmptyValue(value: unknown): boolean {
	return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

/** `fields`와 스키마를 재귀로 훑어 비어 있는 필수 필드 경로를 모은다. */
function collectMissingFields(
	schemaFields: Record<string, Field>,
	values: Record<string, unknown>,
	prefix = "",
): string[] {
	return Object.entries(schemaFields).flatMap(([key, field]): string[] => {
		const path = prefix === "" ? key : `${prefix}.${key}`;
		const value = values[key];
		if (isEmptyValue(value)) return field.required ? [path] : [];
		if (field.type !== "conditional") return [];
		const chosen = value as ConditionalFieldValue;
		const branch = field.options[chosen.option];
		if (branch === undefined) return [path];
		return collectMissingFields(branch.fields, chosen.fields ?? {}, path);
	});
}

/** 발행 전 누락 검증: 슬러그와 필수 필드(조건부 하위 포함) 중 비어 있는 키 목록을 돌려준다. */
export function validateForPublish(collection: Collection, draft: EditorDraft): string[] {
	const missing: string[] = [];
	if (draft.slug === null || draft.slug.trim() === "") missing.push("slug");
	missing.push(...collectMissingFields(collection.fields, draft.fields));
	return missing;
}

/** 두 값을 JSON 정규화로 비교한다(키 순서 무관). */
function canonicalEqual(a: unknown, b: unknown): boolean {
	return stableStringify(a) === stableStringify(b);
}

/** 객체 키를 정렬해 결정적 문자열로 만든다. */
function stableStringify(value: unknown): string {
	if (value === undefined) return "undefined";
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	if (value instanceof Date) return JSON.stringify(value.toISOString());
	if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
	const entries = Object.entries(value as Record<string, unknown>)
		.filter(([, item]) => item !== undefined)
		.sort(([ka], [kb]) => ka.localeCompare(kb));
	return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

/** 기준 스냅샷과 현재 편집 상태가 달라졌는지 판정한다. */
export function isDraftDirty(base: EditorDraft, current: EditorDraft): boolean {
	if ((base.slug ?? null) !== (current.slug ?? null)) return true;
	if ((base.folder_id ?? null) !== (current.folder_id ?? null)) return true;
	if (!canonicalEqual(base.fields, current.fields)) return true;
	if (!canonicalEqual(base.body, current.body)) return true;
	return false;
}

/** 글 객체에서 편집기 스냅샷을 뽑는다. */
export function draftFromEntry(entry: Entry, hasBody: boolean): EditorDraft {
	return {
		slug: entry.slug ?? null,
		folder_id: entry.folder_id ?? null,
		fields: structuredClone(entry.fields),
		...(hasBody ? { body: structuredClone(entry.body ?? { blocks: [] }) } : {}),
	};
}

/** 내 수정본과 최신본의 슬러그·필드·본문 차이를 계산한다. */
export function diffConflict(mine: EditorDraft, latest: EditorDraft, collection: Collection): ConflictDiff {
	const keys = new Set([...Object.keys(collection.fields), ...Object.keys(mine.fields), ...Object.keys(latest.fields)]);
	const fields: ConflictFieldDiff[] = [];
	for (const key of keys) {
		if (!canonicalEqual(mine.fields[key], latest.fields[key])) {
			fields.push({ key, mine: mine.fields[key], latest: latest.fields[key] });
		}
	}
	const mineBodyLines = collectBlockTexts(mine.body?.blocks ?? []);
	const latestBodyLines = collectBlockTexts(latest.body?.blocks ?? []);
	const bodyChanged = !canonicalEqual(mine.body, latest.body);
	return {
		slugChanged: (mine.slug ?? null) !== (latest.slug ?? null),
		mineSlug: mine.slug,
		latestSlug: latest.slug,
		fields,
		bodyChanged,
		mineBodyLines,
		latestBodyLines,
	};
}

/** 조건부 필드의 분기를 바꾸거나 비운다. 이전 분기의 하위 필드 값은 남기지 않는다. */
export function changeConditionalOption(nextOption: string | null | undefined): ConditionalFieldValue | undefined {
	if (!nextOption) return undefined;
	return { option: nextOption, fields: {} };
}
