import { InputError } from "../input-error.ts";
import type { MdxSyntax } from "../types.ts";
import { isRecord, type Value } from "../values.ts";

const JSX_NAME = /^[\p{ID_Start}$_][\p{ID_Continue}$-]*(?::[\p{ID_Start}$_][\p{ID_Continue}$-]*)?$/u;
const DIRECTIVE_ATTRIBUTE = /^[A-Za-z_:][\w:.-]*$/;
/** 지시자 이름. 문장 부호는 안쪽의 `-` · `_`만 쓸 수 있다. */
const DIRECTIVE_NAME = /^[^\s\p{P}\p{S}](?:[^\s\p{P}\p{S}]|[-_](?=[-_]*[^\s\p{P}\p{S}]))*$/u;

/** 따옴표 안에 그대로 쓸 수 있는 문자열. */
const PLAIN = /^[^"&\\{}<>`|\p{Cc}]*$/u;

/** 이름이 지시자로 다시 읽히는지. 아니면 `syntax`가 `"directive"`여도 JSX로 쓴다. */
export function isDirectiveName(name: string): boolean {
	return DIRECTIVE_NAME.test(name);
}

const escapeUnicode = (character: string): string => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`;

/** 객체의 키를 이름순으로 둔다. */
function sortKeys(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(sortKeys);
	if (!isRecord(value)) return value;
	return Object.fromEntries(
		Object.keys(value)
			.sort()
			.map((key) => [key, sortKeys(value[key])]),
	);
}

/** JSON 표현식. 문자열 속의 괄호와 문법 글자는 중괄호의 짝이나 표의 칸을 흩트리지 않게 `\uXXXX`로 쓴다. */
function jsonExpression(value: unknown): string {
	const json = JSON.stringify(sortKeys(value));
	return `{${json.replace(/"(?:[^"\\]|\\.)*"/g, (text) => text.replace(/[{}<>`|]/g, escapeUnicode))}}`;
}

function jsxAttribute(key: string, value: unknown): string {
	if (!JSX_NAME.test(key)) throw new InputError("JSX 속성으로 쓸 수 없는 이름이 있다");
	return typeof value === "string" && PLAIN.test(value) ? `${key}="${value}"` : `${key}=${jsonExpression(value)}`;
}

function directiveAttribute(key: string, value: unknown): string {
	if (!DIRECTIVE_ATTRIBUTE.test(key)) throw new InputError("지시자 속성으로 쓸 수 없는 이름이 있다");
	const text = typeof value === "string" ? value : JSON.stringify(sortKeys(value));
	const encoded = text.replace(/["&{}[\]<>`|\\\p{Cc}]/gu, (character) => `&#${character.charCodeAt(0)};`);
	return `${key}="${encoded}"`;
}

/** 속성들을 이름순으로 이어 쓴다. */
export function writeAttributes(attrs: Value, syntax: MdxSyntax): string {
	const write = syntax === "jsx" ? jsxAttribute : directiveAttribute;
	return Object.keys(attrs)
		.sort()
		.filter((key) => attrs[key] !== undefined)
		.map((key) => write(key, attrs[key]))
		.join(" ");
}
