import type { Field } from "../../../data/types.ts";

// 코어 Field의 모든 속성은 이곳에서 비교 방법과 편집 역할을 가진다. 종류에만 있는 속성도 빠지면 타입 검사가 실패한다.
type Keys<T> = T extends unknown ? keyof T : never;
type FieldKey = Keys<Field>;
type Attribute =
	| { role: "fixed" | "options"; value: (field: Field) => unknown; labelKey: string }
	| {
			role: "editable";
			value: (field: Field) => unknown;
			labelKey: string;
			apply: (field: Field, mine: Field) => Field;
	  };

/** 문자열의 빈 값과 필수/다건의 false는 없음과 같다. 숫자 0은 없음과 다르다. */
export const fieldAttributes = {
	type: { role: "fixed", labelKey: "type", value: (field: Field) => field.type },
	label: {
		role: "editable",
		labelKey: "label",
		value: (field: Field) => field.label || "",
		apply: (field: Field, mine: Field) => {
			const next = { ...field };
			if (mine.label) next.label = mine.label;
			else delete next.label;
			return next;
		},
	},
	description: {
		role: "editable",
		labelKey: "description",
		value: (field: Field) => field.description || "",
		apply: (field: Field, mine: Field) => {
			const next = { ...field };
			if (mine.description) next.description = mine.description;
			else delete next.description;
			return next;
		},
	},
	required: {
		role: "editable",
		labelKey: "required",
		value: (field: Field) => field.required === true,
		apply: (field: Field, mine: Field) => {
			const next = { ...field };
			if (mine.required) next.required = true;
			else delete next.required;
			return next;
		},
	},
	many: {
		role: "fixed",
		labelKey: "many",
		value: (field: Field) => "many" in field && field.many === true,
		applies: (type: Field["type"]) => type === "select" || type === "media" || type === "relation",
	},
	max: {
		role: "editable",
		labelKey: "max",
		value: (field: Field) => (field.type === "text" ? (field.max ?? null) : null),
		apply: (field: Field, mine: Field) => {
			if (field.type !== "text" || mine.type !== "text") return field;
			const next = { ...field };
			if (mine.max === undefined) delete next.max;
			else next.max = mine.max;
			return next;
		},
	},
	to: { role: "fixed", labelKey: "target", value: (field: Field) => (field.type === "relation" ? field.to : null) },
	options: {
		role: "options",
		labelKey: "option",
		branchLabelKey: "branch",
		value: (field: Field): readonly string[] =>
			field.type === "select" ? field.options : field.type === "conditional" ? Object.keys(field.options) : [],
	},
} as const satisfies Record<
	FieldKey,
	Attribute & { applies?: (type: Field["type"]) => boolean; branchLabelKey?: string }
>;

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
	for (const attribute of Object.values(fieldAttributes)) {
		if (attribute.role === "editable" && attribute.value(base) !== attribute.value(mine))
			next = attribute.apply(next, mine);
	}
	return next;
}
