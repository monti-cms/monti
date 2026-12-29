import { type Expression, Parser, type Property, type SpreadElement } from "acorn";
import jsx from "acorn-jsx";
import { InputError } from "../input-error.ts";
import { assertSafeKey, type Value } from "../values.ts";
import { assertSafeLiterals } from "./literal-limits.ts";

// JSX 태그 하나를 이름과 속성으로 읽는다. 속성은 JSON으로 적을 수 있는 리터럴만 값으로 풀고 실행하지 않는다.

/** 값을 미리 알 수 없는 표현식. */
const DYNAMIC = Symbol("dynamic");

export interface Tag {
	/** 조각(`<>`)이면 빈 문자열이다. */
	name: string;
	kind: "open" | "close" | "void";
	attrs: Value;
	/** 스프레드나 리터럴이 아닌 표현식 속성이 있는지. */
	isDynamic: boolean;
}

/** `acorn-jsx`가 만드는 노드 가운데 읽는 부분. `acorn`의 타입에는 없다. */
interface JsxName {
	type: "JSXIdentifier" | "JSXNamespacedName" | "JSXMemberExpression";
	name: string | JsxName;
	namespace: JsxName;
	object: JsxName;
	property: JsxName;
}

type JsxAttribute =
	| { type: "JSXSpreadAttribute" }
	| {
			type: "JSXAttribute";
			name: JsxName;
			value: Expression | { type: "JSXExpressionContainer"; expression: Expression } | null;
	  };

interface JsxElement {
	openingElement: { name: JsxName; attributes: JsxAttribute[] };
}

const JsxParser = Parser.extend(jsx());

const isJsxElement = (node: object): node is JsxElement => "openingElement" in node;

function nameOf(node: JsxName): string {
	if (node.type === "JSXMemberExpression") return `${nameOf(node.object)}.${nameOf(node.property)}`;
	const own = typeof node.name === "string" ? node.name : nameOf(node.name);
	return node.type === "JSXNamespacedName" ? `${nameOf(node.namespace)}:${own}` : own;
}

function propertyKey({ key, computed }: Property): string | undefined {
	if (key.type === "Literal") return String(key.value);
	return key.type === "Identifier" && !computed ? key.name : undefined;
}

function objectOf(properties: readonly (Property | SpreadElement)[]): Value | typeof DYNAMIC {
	const value: Value = {};
	let isDynamic = false;
	for (const property of properties) {
		const key = property.type === "Property" ? propertyKey(property) : undefined;
		if (key !== undefined) assertSafeKey(key);
		const child =
			property.type === "Property" && property.kind === "init" && !property.shorthand
				? literalOf(property.value)
				: DYNAMIC;
		if (key === undefined || child === DYNAMIC) isDynamic = true;
		else value[key] = child;
	}
	return isDynamic ? DYNAMIC : value;
}

function arrayOf(elements: readonly (Expression | SpreadElement | null)[]): unknown[] | typeof DYNAMIC {
	const values = elements.map((element) =>
		element === null || element.type === "SpreadElement" ? DYNAMIC : literalOf(element),
	);
	return values.includes(DYNAMIC) ? DYNAMIC : values;
}

/** JSON으로 적을 수 있는 리터럴의 값. 그 밖의 표현식은 `DYNAMIC`이다. */
function literalOf(node: Expression): unknown {
	if (node.type === "Literal") return node.regex || node.bigint ? DYNAMIC : node.value;
	if (node.type === "ArrayExpression") return arrayOf(node.elements);
	if (node.type === "ObjectExpression") return objectOf(node.properties);
	if (node.type === "UnaryExpression" && node.operator === "-") {
		const value = literalOf(node.argument);
		return typeof value === "number" ? -value : DYNAMIC;
	}
	return DYNAMIC;
}

function attributeValue(attribute: JsxAttribute): unknown {
	if (attribute.type === "JSXSpreadAttribute") return DYNAMIC;
	if (attribute.value === null) return true;
	return literalOf(attribute.value.type === "JSXExpressionContainer" ? attribute.value.expression : attribute.value);
}

function attributesOf(attributes: readonly JsxAttribute[]): Pick<Tag, "attrs" | "isDynamic"> {
	const attrs: Value = {};
	let isDynamic = false;
	for (const attribute of attributes) {
		assertSafeLiterals(attribute);
		const value = attributeValue(attribute);
		const key = attribute.type === "JSXAttribute" ? nameOf(attribute.name) : undefined;
		if (key !== undefined) assertSafeKey(key);
		if (key === undefined || value === DYNAMIC) isDynamic = true;
		else attrs[key] = value;
	}
	return { attrs, isDynamic };
}

/** 태그 하나의 원문(`<Callout tone="info">`, `</Callout>`)을 읽는다. */
export function parseTag(source: string): Tag {
	const plain: Pick<Tag, "attrs" | "isDynamic"> = { attrs: {}, isDynamic: false };
	const closing = /^<\s*\/([^>]*)>$/.exec(source);
	if (closing) return { name: (closing[1] ?? "").replace(/\s/g, ""), kind: "close", ...plain };
	if (/^<\s*>$/.test(source)) return { name: "", kind: "open", ...plain };
	const isVoid = /\/\s*>$/.test(source);
	const node: object = JsxParser.parseExpressionAt(source.replace(/(?:\/\s*)?>$/, "/>"), 0, { ecmaVersion: "latest" });
	if (!isJsxElement(node)) throw new InputError("JSX 태그를 해석할 수 없다");
	const { name, attributes } = node.openingElement;
	return { name: nameOf(name), kind: isVoid ? "void" : "open", ...attributesOf(attributes) };
}
