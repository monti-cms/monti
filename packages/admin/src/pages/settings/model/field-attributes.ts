import type { Field } from "../../../data/types.ts";

// 코어 필드의 속성마다 비교·병합 방법과 입력칸에서 스키마로 옮기는 방법을 함께 정한다.
type Keys<T> = T extends unknown ? keyof T : never;
type FieldKey = Keys<Field>;

export interface FieldDraft {
	type: Field["type"];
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
	/** 아직 더하지 않은 선택지나 분기 이름. */
	pending: string;
}

type EditableKey = FieldKey & keyof FieldDraft;

type EditableAttribute<K extends EditableKey> = {
	role: "editable";
	draftKey: K;
	labelKey: string;
	kindScoped: boolean;
	value: (field: Field) => unknown;
	project: (field: Field) => readonly [K, FieldDraft[K]];
	write: (field: Field, draft: FieldDraft, saved?: Field) => Field;
	apply: (field: Field, mine: Field) => Field;
};

type Attribute<K extends FieldKey> =
	| {
			role: "fixed" | "options";
			value: (field: Field) => unknown;
			labelKey: string;
			applies?: (type: Field["type"]) => boolean;
			branchLabelKey?: string;
	  }
	| (K extends EditableKey ? EditableAttribute<K> : never);

interface DraftCodec<K extends EditableKey, V, Label extends string> {
	labelKey: Label;
	kindScoped: boolean;
	value: (field: Field) => V;
	toDraft: (value: V) => FieldDraft[K];
	fromDraft: (value: FieldDraft[K], saved: V | undefined) => V;
	applyValue: (field: Field, value: V) => Field;
}

/** 편집 속성을 선언하려면 같은 키의 초안 값과 양방향 변환을 정해야 한다. 병합과 저장 모두 같은 값을 쓰는 함수로 옮긴다. */
function editableAttribute<K extends EditableKey, V, const Label extends string>(
	key: K,
	codec: DraftCodec<K, V, Label>,
) {
	const { labelKey, kindScoped, value, toDraft, fromDraft, applyValue } = codec;
	return {
		role: "editable" as const,
		draftKey: key,
		labelKey,
		kindScoped,
		value,
		project: (field: Field) => [key, toDraft(value(field))] as const,
		write: (field: Field, draft: FieldDraft, saved?: Field) =>
			applyValue(field, fromDraft(draft[key], saved && value(saved))),
		apply: (field: Field, mine: Field) => applyValue(field, value(mine)),
	};
}

/** 손대지 않은 이름·설명은 다듬지 않고, 비운 값은 지운다. */
function textAttribute<K extends "label" | "description">(key: K) {
	return editableAttribute(key, {
		labelKey: key,
		kindScoped: false,
		value: (field) => field[key] || "",
		toDraft: (value) => value,
		fromDraft: (written, saved) => (written === saved ? written : written.trim()),
		applyValue: (field, value) => {
			const next = { ...field };
			if (value) next[key] = value;
			else delete next[key];
			return next;
		},
	});
}

/** 종류에만 있는 속성도 빠지면 타입 검사가 실패한다. 숫자 0은 없음과 다르다. */
export const fieldAttributes = {
	type: { role: "fixed", labelKey: "type", value: (field: Field) => field.type },
	label: textAttribute("label"),
	description: textAttribute("description"),
	required: editableAttribute("required", {
		labelKey: "required",
		kindScoped: false,
		value: (field) => field.required === true,
		toDraft: (value) => value,
		fromDraft: (value) => value,
		applyValue: (field, value) => {
			const next = { ...field };
			if (value) next.required = true;
			else delete next.required;
			return next;
		},
	}),
	many: {
		role: "fixed",
		labelKey: "many",
		value: (field: Field) => "many" in field && field.many === true,
		applies: (type: Field["type"]) => type === "select" || type === "media" || type === "relation",
	},
	max: editableAttribute("max", {
		labelKey: "max",
		kindScoped: true,
		value: (field) => (field.type === "text" ? (field.max ?? null) : null),
		toDraft: (value) => String(value ?? ""),
		fromDraft: (written) => (written.trim() ? Number(written) : null),
		applyValue: (field, value) => {
			if (field.type !== "text") return field;
			const next = { ...field };
			if (value === null) delete next.max;
			else next.max = value;
			return next;
		},
	}),
	to: { role: "fixed", labelKey: "target", value: (field: Field) => (field.type === "relation" ? field.to : null) },
	options: {
		role: "options",
		labelKey: "option",
		branchLabelKey: "branch",
		value: (field: Field): readonly string[] =>
			field.type === "select" ? field.options : field.type === "conditional" ? Object.keys(field.options) : [],
	},
} as const satisfies { [K in FieldKey]: Attribute<K> };

const editable = Object.values(fieldAttributes).filter((attribute) => attribute.role === "editable");
type DraftAttributeKey = (typeof editable)[number]["draftKey"];
type AttributeDraft = Pick<FieldDraft, DraftAttributeKey>;
export type TextDraftAttributeKey = {
	[K in DraftAttributeKey]: Extract<FieldDraft[K], string> extends never ? never : K;
}[DraftAttributeKey];

/** 입력칸의 미확정 글자를 남길 때도 편집 속성의 키를 사용한다. */
export const editableDraftKeys = editable.map((attribute) => attribute.draftKey);

/** 편집 속성은 같은 선언에서 초안으로 들여온다. */
export function editableDraftOf(field: Field): AttributeDraft {
	return Object.fromEntries(editable.map((attribute) => attribute.project(field))) as AttributeDraft;
}

/** 종류를 바꿀 때 그 종류에만 있는 편집 값만 새로 시작한다. */
export function kindDraftOf(field: Field): Partial<AttributeDraft> {
	return Object.fromEntries(
		editable.filter((attribute) => attribute.kindScoped).map((attribute) => attribute.project(field)),
	);
}

/** 입력칸 값을 스키마로 옮긴다. 비운 선택 속성도 선언한 쓰기 규칙대로 지운다. */
export function writeEditableAttributes(field: Field, draft: FieldDraft, saved?: Field): Field {
	let next = field;
	for (const attribute of editable)
		next = attribute.write(next, draft, attribute.kindScoped && saved?.type !== field.type ? undefined : saved);
	return next;
}

/** 필드 자신의 값. 조건부 하위 필드는 호출하는 쪽에서 같은 규칙으로 재귀 비교한다. */
export const attributesOf = (field: Field) => Object.values(fieldAttributes).map((attribute) => attribute.value(field));

/** 만든 뒤에는 못 바꾸는 값만 비교한다. */
export function hasSameStructure(a: Field, b: Field): boolean {
	return Object.values(fieldAttributes).every(
		(attribute) => attribute.role !== "fixed" || attribute.value(a) === attribute.value(b),
	);
}

/** 바꾼 속성만 최신 필드에 얹는다. 선택지·분기는 이름 목록과 하위 필드 병합 규칙을 따로 쓴다. */
export function mergeFieldAttributes(latest: Field, base: Field, mine: Field): Field {
	let next = latest;
	for (const attribute of editable) {
		if (attribute.value(base) !== attribute.value(mine)) next = attribute.apply(next, mine);
	}
	return next;
}
