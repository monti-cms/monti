import type { BlockDefinition, MarkDefinition } from "@monti-cms/core";
import type { z } from "zod";
import { withoutCatch } from "./schema-without-catch.ts";

// 맞춤 블록과 맞춤 마크의 Zod 속성 스키마에서 편집 칸을 뽑고, 고친 속성을 검사한다.

/** 속성을 고칠 맞춤 블록이나 마크의 정의. `holds`는 블록에만 있다. */
export type AttrDefinition = MarkDefinition & Partial<Pick<BlockDefinition, "holds">>;

/** 속성 하나를 고치는 칸. */
export interface AttrField {
	name: string;
	kind: "enum" | "boolean" | "number" | "string";
	/** 값이 없으면 저장할 수 없는 속성. */
	required: boolean;
	nullable: boolean;
	/** 적지 않았을 때 스키마가 쓰는 값. */
	fallback?: unknown;
	/** `enum`의 선택지. */
	options?: readonly string[];
	/** 여러 줄을 쓰는 글. */
	multiline?: boolean;
}

/** core가 블록에서 따로 검사하는 미디어 속성. 블록에서는 글자로 고치지 않고, 마크에서는 보통 속성이다. */
const RESERVED = new Set(["mediaId", "mediaIds"]);

type Schema = z.core.$ZodTypes;

/** 감싼 것(`optional` · `default` · `nullable` · `readonly` 등)을 벗긴 스키마와, 벗기며 알게 된 것. */
function unwrap(schema: z.core.$ZodType): { inner: Schema; nullable: boolean; fallback?: unknown } {
	const def = (schema as Schema)._zod.def;
	switch (def.type) {
		case "nullable":
			return { ...unwrap(def.innerType), nullable: true };
		case "default":
		case "prefault":
			return { ...unwrap(def.innerType), fallback: def.defaultValue };
		case "optional":
		case "nonoptional":
		case "readonly":
		case "catch":
			return unwrap(def.innerType);
		default:
			return { inner: schema as Schema, nullable: false };
	}
}

/** 속성 하나의 칸. 자동으로 고칠 수 없는 종류(안쪽 객체 · 배열 등)면 `null`이다. */
function fieldOf(name: string, schema: z.core.$ZodType): AttrField | null {
	const { inner, nullable, fallback } = unwrap(schema);
	const { def } = inner._zod;
	const base = { name, required: schema._zod.optin === undefined, nullable, fallback };
	if (def.type === "string" || def.type === "number" || def.type === "boolean") return { ...base, kind: def.type };
	if (def.type !== "enum") return null;
	const options = Object.values(def.entries);
	return options.every((option) => typeof option === "string") ? { ...base, kind: "enum", options } : null;
}

/** 정의의 속성 칸들, 스키마에 적힌 차례로. 자식이 없는 블록의 `source`(수식 · 도표의 원본)만 여러 줄 칸이다. */
export function attrFields({ attrs, holds }: AttrDefinition): AttrField[] {
	if (!attrs) return [];
	const { def } = unwrap(attrs).inner._zod;
	if (def.type !== "object") return [];
	const isBlock = holds !== undefined;
	const fields = Object.entries(def.shape).flatMap(([name, schema]) =>
		isBlock && RESERVED.has(name) ? [] : (fieldOf(name, schema) ?? []),
	);
	return fields.map((field) =>
		holds === "nothing" && field.kind === "string" && field.name === "source" ? { ...field, multiline: true } : field,
	);
}

/** 칸을 비웠을 때의 값. 없어도 되는 속성은 `undefined`라 빠진다. */
const blankOf = ({ kind, required, nullable }: AttrField): unknown => {
	if (!required) return undefined;
	if (nullable) return null;
	return kind === "string" ? "" : undefined;
};

/** 글자를 치는 칸의 글을 속성 값으로 바꾼다. */
export function typedValue(field: AttrField, text: string): unknown {
	if (text === "") return blankOf(field);
	return field.kind === "number" ? Number(text) : text;
}

const STARTS = { string: "", number: 0, boolean: false } as const;

/** 새로 넣을 블록이나 마크의 속성과, 그대로 넣을 수 있는지(`ready`) · 먼저 입력을 받아야 하는지 · 자동으로 넣을 수 없는지. */
export interface InitialAttrs {
	status: "ready" | "needs-input" | "unsupported";
	attrs: Record<string, unknown>;
}

/** 필수 속성만 채운 처음 속성. 없어도 되는 속성은 적지 않는다. */
export function initialAttrs(definition: AttrDefinition): InitialAttrs {
	const fields = attrFields(definition);
	const attrs = Object.fromEntries(
		fields
			.filter((field) => field.required)
			.map((field) => [field.name, field.kind === "enum" ? field.options?.[0] : STARTS[field.kind]]),
	);
	const issues = definition.attrs?.safeParse(attrs).error?.issues ?? [];
	if (issues.length === 0) return { status: "ready", attrs };
	const isEditable = ({ path }: z.core.$ZodIssue) =>
		path.length === 0 ? fields.length > 0 : fields.some((field) => field.name === path[0]);
	return { status: issues.every(isEditable) ? "needs-input" : "unsupported", attrs };
}

/** 감싼 것과 `z.lazy()`를 벗긴 객체의 속성 스키마들. 객체가 아니면 비어 있다. 기본값은 읽지 않는다. */
function shapeOf(schema: z.core.$ZodType): z.core.$ZodShape {
	const seen = new Set<z.core.$ZodType>();
	let inner = schema;
	while (!seen.has(inner)) {
		seen.add(inner);
		const { def } = (inner as Schema)._zod;
		if (def.type === "object") return def.shape;
		// `getter`를 다시 부르면 전체를 검사한 것과 다른 스키마가 올 수 있다.
		if (def.type === "lazy") inner = (inner as z.core.$ZodLazy)._zod.innerType;
		else if ("innerType" in def) inner = def.innerType;
	}
	return {};
}

/**
 * 저장된 속성에서 정의에 맞는 것. 모두 맞으면 받은 그대로 돌려주고, 정의가 바뀌기 전에 저장한 것처럼 맞지 않는 것이 있으면 저마다 맞는
 * 속성만 남긴다. `.catch()`가 가린 깨진 값도 맞지 않는 것이다. 사이트가 받는 타입은 스키마의 입력 타입이라 스키마를 거친 값으로 바꾸지 않는다.
 */
export function validAttrs(
	definition: AttrDefinition,
	attrs: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
	if (!definition.attrs) return attrs;
	const schema = withoutCatch(definition.attrs);
	if (schema.safeParse(attrs).success) return attrs;
	return Object.fromEntries(
		Object.entries(shapeOf(schema))
			.filter(([name, each]) => Object.hasOwn(attrs, name) && (each as z.ZodType).safeParse(attrs[name]).success)
			.map(([name]) => [name, attrs[name]]),
	);
}

/** 정의에 적힌 속성이 하나도 남지 않았는지. 정의에 없는 속성은 남은 것으로 치지 않는다. 어떤 속성이 있는지 알 수 없는 정의면 `false`다. */
export function isEmptied({ attrs: schema }: AttrDefinition, attrs: Readonly<Record<string, unknown>>): boolean {
	const names = schema ? Object.keys(shapeOf(schema)) : [];
	return names.length > 0 && names.every((name) => attrs[name] === undefined);
}

/** 스키마에 문구가 없는 오류의 까닭. */
export interface AttrReasons {
	required: string;
	invalid: string;
}

/** 칸 이름마다의 오류. 칸이 없는 속성이나 전체의 오류는 빈 이름에 모은다. */
export type AttrErrors = Readonly<Record<string, string>>;

/**
 * 속성에 바꾼 것만 합쳐 검사한다. 스키마를 거친 값이 아니라 합친 값을 돌려주므로 예약 속성과 스키마에 없는 속성이 그대로 남는다.
 * `undefined`로 바꾸면 그 속성이 빠진다.
 */
export function changeAttrs(
	definition: AttrDefinition,
	before: Readonly<Record<string, unknown>>,
	patch: Readonly<Record<string, unknown>>,
	reasons: AttrReasons,
): { attrs: Record<string, unknown>; errors: AttrErrors | null } {
	const attrs = Object.fromEntries(Object.entries({ ...before, ...patch }).filter(([, value]) => value !== undefined));
	const isBlank = (input: unknown) => input === undefined || input === null || input === "";
	const result = definition.attrs?.safeParse(attrs, {
		error: ({ input }) => (isBlank(input) ? reasons.required : reasons.invalid),
	});
	if (!result?.error) return { attrs, errors: null };
	const names = new Set(attrFields(definition).map((field) => field.name));
	const errors: Record<string, string> = {};
	for (const { path, message } of result.error.issues) {
		const name = names.has(String(path[0])) ? String(path[0]) : "";
		errors[name] ??= message;
	}
	return { attrs, errors };
}
