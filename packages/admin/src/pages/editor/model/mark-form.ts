import type { MarkDefinition } from "@monti-cms/core";
import { type AttrField, attrFields, initialAttrs } from "./zod-attrs.ts";

/** 맞춤 마크의 속성을 고치는 방법. */
export interface MarkForm {
	/** 자동 폼의 모양: 한 줄 글 하나(`line`), 칸 목록(`fields`), 칸이 없음(`none`). */
	auto: "none" | "line" | "fields";
	fields: readonly AttrField[];
	/** 마크가 없는 글자에 새로 걸 수 있는지. 자동으로 채울 수 없는 필수 속성이 있으면 전용 `Editor`나 `onAction`이 있어야 한다. */
	canAdd: boolean;
	/** 고칠 것이 있는지. 없으면 켜고 끄기만 하는 마크다. 속성 정의가 없으면 전용 `Editor`가 있어도 고칠 것이 없다. */
	canEdit: boolean;
	/** 커서를 두면 카드로 속성을 보일지. 고칠 방법이 없어도 속성이 있거나 전용 `Card`가 있으면 보인다. */
	hasCard: boolean;
}

/** 사이트가 마크에 준 것: 속성을 고치는 `Editor`, 단추가 대신 하는 일(`onAction`), 커서 카드(`Card`). */
interface MarkParts {
	Editor?: unknown;
	onAction?: unknown;
	Card?: unknown;
}

/** 정의와 사이트가 준 것으로 마크를 거는 방법과 고치는 방법을 정한다. */
export function markForm(definition: MarkDefinition, { Editor, onAction, Card }: MarkParts = {}): MarkForm {
	const hasEditor = Editor !== undefined;
	const fields = attrFields(definition);
	const hasAttrs = definition.attrs !== undefined;
	const isLine = fields.length === 1 && fields[0]?.kind === "string";
	return {
		auto: fields.length === 0 ? "none" : isLine ? "line" : "fields",
		fields,
		canAdd: hasEditor || onAction !== undefined || initialAttrs(definition).status !== "unsupported",
		canEdit: hasAttrs && (hasEditor || fields.length > 0),
		hasCard: hasAttrs || Card !== undefined,
	};
}

/** 카드에 보일 속성 값. 칸 하나면 값만, 여럿이면 칸마다 `이름: 값`을 늘어놓고, 칸이 하나도 없으면 속성을 모두 적는다. */
export function markSummary({ fields }: MarkForm, attrs: Readonly<Record<string, unknown>>): string {
	if (fields.length === 0) return attrsSummary(attrs);
	const shown = fields.filter(({ name }) => attrs[name] !== undefined && attrs[name] !== null);
	if (fields.length === 1) return shown.map(({ name }) => String(attrs[name])).join("");
	return attrsSummary(Object.fromEntries(shown.map(({ name }) => [name, attrs[name]])));
}

/** 속성을 한 줄로 줄인 글(`tone: warning · title: 주의`). */
export const attrsSummary = (attrs: Readonly<Record<string, unknown>>): string =>
	Object.entries(attrs)
		.map(([name, value]) => `${name}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
		.join(" · ");
