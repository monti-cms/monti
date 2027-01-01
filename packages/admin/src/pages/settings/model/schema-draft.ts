import type { CollectionIcon } from "@monti-cms/core/icons";
import type { Collection, Field } from "../../../data/types.ts";
import type { FieldType } from "./schema-edit.ts";
import { type KeyProblem, validateBranchName } from "./schema-keys.ts";

// 컬렉션 · 필드를 고치는 동안의 초안. 입력칸 값 그대로 지니고, 저장할 때 스키마 모양으로 바꾼다.

export interface CollectionDraft {
	label: string;
	key: string;
	description: string;
	body: boolean;
	/** 고른 아이콘. 없으면 기본 아이콘이다. */
	icon?: CollectionIcon;
}

export interface FieldDraft {
	type: FieldType;
	label: string;
	key: string;
	description: string;
	required: boolean;
	many: boolean;
	/** 관계 필드가 가리키는 컬렉션. */
	to: string;
	/** 최대 글자 칸에 적은 그대로. */
	max: string;
	/** 선택지나 분기 이름. 적힌 차례가 저장되는 차례다. */
	options: readonly string[];
	/** `+ 선택지 추가` · `+ 분기 추가` 칸에 적고 아직 더하지 않은 이름. */
	pending: string;
}

/** 여러 개를 고를 수 있는 종류. */
export const hasMany = (type: FieldType): boolean => type === "select" || type === "media" || type === "relation";

export const EMPTY_COLLECTION_DRAFT: CollectionDraft = { label: "", key: "", description: "", body: true };

export function collectionDraftOf(key: string, { label, description, body, icon }: Collection): CollectionDraft {
	return { label: label ?? "", key, description: description ?? "", body: body === true, icon };
}

export function emptyFieldDraft(to: string): FieldDraft {
	const blank = { label: "", key: "", description: "", max: "", pending: "" };
	return { ...blank, type: "text", required: false, many: false, to, options: [] };
}

function optionNamesOf(field: Field): readonly string[] {
	if (field.type === "select") return field.options;
	return field.type === "conditional" ? Object.keys(field.options) : [];
}

export function fieldDraftOf(key: string, field: Field): FieldDraft {
	return {
		type: field.type,
		label: field.label ?? "",
		key,
		description: field.description ?? "",
		required: field.required === true,
		many: "many" in field && field.many === true,
		to: field.type === "relation" ? field.to : "",
		max: field.type === "text" && field.max !== undefined ? String(field.max) : "",
		options: optionNamesOf(field),
		pending: "",
	};
}

/** 종류를 바꾼 초안. 종류에 딸린 값은 처음으로 돌린다. */
export function withType(draft: FieldDraft, type: FieldType): FieldDraft {
	return { ...draft, type, many: false, max: "", options: [], pending: "" };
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

/** 초안을 스키마 필드로 바꾼다. `saved`를 주면 이름이 같은 분기의 하위 필드를 이어받는다. */
export function fieldFromDraft(draft: FieldDraft, saved?: Field): Field {
	const { type } = draft;
	const meta = { ...textMeta(draft, saved), ...(draft.required && { required: true }) };
	const many = draft.many && { many: true };
	if (type === "text") return { ...meta, type, ...(draft.max.trim() && { max: Number(draft.max) }) };
	if (type === "select") return { ...meta, type, ...many, options: [...draft.options] };
	if (type === "media") return { ...meta, type, ...many };
	if (type === "relation") return { ...meta, type, to: draft.to, ...many };
	if (type !== "conditional") return { ...meta, type };
	const branches = saved?.type === "conditional" ? saved.options : {};
	const options = draft.options.map((name) => [name, Object.hasOwn(branches, name) ? branches[name] : { fields: {} }]);
	return { ...meta, type, options: Object.fromEntries(options) };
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
