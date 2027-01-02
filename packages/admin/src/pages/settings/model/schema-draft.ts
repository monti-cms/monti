import type { CollectionIcon } from "@monti-cms/core/icons";
import type { Collection, Field } from "../../../data/types.ts";
import {
	editableDraftOf,
	type FieldDraft,
	fieldAttributes,
	kindDraftOf,
	writeEditableAttributes,
} from "./field-attributes.ts";
import type { FieldType } from "./schema-edit.ts";
import { type KeyProblem, validateBranchName } from "./schema-keys.ts";

export type { FieldDraft } from "./field-attributes.ts";

// 컬렉션 · 필드를 고치는 동안의 초안. 입력칸 값 그대로 지니고, 저장할 때 스키마 모양으로 바꾼다.

export interface CollectionDraft {
	label: string;
	key: string;
	description: string;
	body: boolean;
	/** 고른 아이콘. 없으면 기본 아이콘이다. */
	icon?: CollectionIcon;
}

/** 여러 개를 고를 수 있는 종류. */
export const hasMany = fieldAttributes.many.applies;

export const EMPTY_COLLECTION_DRAFT: CollectionDraft = { label: "", key: "", description: "", body: true };

export function collectionDraftOf(key: string, { label, description, body, icon }: Collection): CollectionDraft {
	return { label: label ?? "", key, description: description ?? "", body: body === true, icon };
}

export function emptyFieldDraft(to: string): FieldDraft {
	return { ...fieldDraftOf("", { type: "text" }), to };
}

export function fieldDraftOf(key: string, field: Field): FieldDraft {
	return {
		type: field.type,
		...editableDraftOf(field),
		key,
		many: fieldAttributes.many.value(field),
		to: fieldAttributes.to.value(field) ?? "",
		options: fieldAttributes.options.value(field),
		pending: "",
	};
}

/** 종류를 바꾼 초안. 종류에 딸린 값은 처음으로 돌린다. */
export function withType(draft: FieldDraft, type: FieldType): FieldDraft {
	const next = { ...draft, type, many: false, options: [], pending: "" };
	return { ...next, ...kindDraftOf(structuralField(next)) };
}

/** 초안이 처음 값과 달라 저장할 것이 있는지. 빈칸만 적은 추가 칸은 세지 않는다. */
export function isChanged<D extends CollectionDraft | FieldDraft>(draft: D, saved: D): boolean {
	const comparable = (value: D) =>
		JSON.stringify("pending" in value ? { ...value, pending: value.pending.trim() } : value);
	return comparable(draft) !== comparable(saved);
}

type TextMeta = Pick<Field, "label" | "description">;

/** 이름 · 설명처럼 비우면 적지 않는 값. 손대지 않은 값은 다듬지 않고 저장된 그대로 둬야 고친 것으로 세지 않는다. */
function textMeta(draft: Required<TextMeta>, saved: TextMeta = {}): TextMeta {
	const settle = (name: keyof TextMeta) => (draft[name] === saved[name] ? draft[name] : draft[name].trim());
	const [label, description] = [settle("label"), settle("description")];
	return { ...(label && { label }), ...(description && { description }) };
}

/** 초안을 스키마 컬렉션으로 바꾼다. `saved`를 주면 필드를 이어받는다. */
export function collectionFromDraft(draft: CollectionDraft, saved?: Collection): Collection {
	const { icon, body } = draft;
	const meta = { ...textMeta(draft, saved), ...(icon && { icon }), ...(body && { body: true }) };
	return { ...meta, fields: saved?.fields ?? {} };
}

/** 기존 종류라면 편집칸에 없는 속성도 이어받는다. 종류가 바뀌면 새 필드의 구조만 만든다. */
function structuralField(draft: FieldDraft, saved?: Field): Field {
	const { type } = draft;
	const base = { ...(saved?.type === type ? saved : undefined) };
	if ("many" in base) delete base.many;
	const many = draft.many && { many: true };
	if (type === "text" || type === "number" || type === "boolean" || type === "date") return { ...base, type };
	if (type === "select") return { ...base, type, ...many, options: [...draft.options] };
	if (type === "media") return { ...base, type, ...many };
	if (type === "relation") return { ...base, type, to: draft.to, ...many };
	if (type !== "conditional") throw new Error(`지원하지 않는 필드 종류: ${type satisfies never}`);
	const branches = saved?.type === "conditional" ? saved.options : {};
	const options = draft.options.map((name) => [name, Object.hasOwn(branches, name) ? branches[name] : { fields: {} }]);
	return { ...base, type, options: Object.fromEntries(options) };
}

/** 초안의 편집 값만 기존 필드의 구조에 얹는다. */
export function fieldFromDraft(draft: FieldDraft, saved?: Field): Field {
	return writeEditableAttributes(structuralField(draft, saved), draft, saved);
}

/** 1 이상이고 숫자로 바꿔도 값이 달라지지 않는 정수인지. */
const isMaxLength = (written: string): boolean =>
	/^\d+$/.test(written) && Number(written) >= 1 && Number.isSafeInteger(Number(written));

type FieldOptionsProblem = "max" | "noOptions" | "noBranches" | "target";

interface FieldOptionsInput {
	type: FieldType;
	max?: string | number;
	options?: readonly string[] | Readonly<Record<string, unknown>>;
	to?: string;
}

/** 종류에 딸린 값을 검사한다: 최대 글자는 1 이상의 정수, 선택지 · 분기는 하나 이상, 관계는 있는 컬렉션. */
export function validateFieldOptions(
	{ type, max = "", options = [], to = "" }: FieldOptionsInput,
	collectionKeys: readonly string[],
): { ok: true } | { ok: false; reason: FieldOptionsProblem } {
	const written = String(max).trim();
	if (type === "text" && written !== "" && !isMaxLength(written)) return { ok: false, reason: "max" };
	if (type === "select" && Object.keys(options).length === 0) return { ok: false, reason: "noOptions" };
	if (type === "conditional" && Object.keys(options).length === 0) return { ok: false, reason: "noBranches" };
	if (type === "relation" && !collectionKeys.includes(to)) return { ok: false, reason: "target" };
	return { ok: true };
}

/** 추가 칸에 적은 이름을 선택지나 분기 목록에 더한다. 빈칸이면 `"empty"`로 거절한다. */
export function takePending(draft: FieldDraft): { ok: true; draft: FieldDraft } | { ok: false; reason: KeyProblem } {
	const name = draft.pending.trim();
	if (draft.type === "conditional") {
		const checked = validateBranchName(name, { field: draft.key.trim(), taken: draft.options });
		if (!checked.ok) return checked;
	} else if (name === "") return { ok: false, reason: "empty" };
	else if (draft.options.includes(name)) return { ok: false, reason: "duplicate" };
	return { ok: true, draft: { ...draft, options: [...draft.options, name], pending: "" } };
}
