import type { ParseResult } from "@babel/parser";
import { MontiError } from "./errors";

type Statement = ParseResult["program"]["body"][number];
type Exported = Extract<Statement, { type: "ExportDefaultDeclaration" }>["declaration"];
type ObjectLiteral = Extract<Exported, { type: "ObjectExpression" }>;

/** 타입 단언과 satisfies는 실행 시 값이 아니므로 그 안쪽 식을 본다. */
function unwrap(node: Exported): Exported {
	while (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression" || node.type === "TSTypeAssertion") {
		node = node.expression;
	}
	return node;
}

/** 기본 내보내기에 직접 적힌 객체 또는 defineConfig에 전달한 단일 객체만 편집한다. */
function exportedObject(declaration: Exported): ObjectLiteral | undefined {
	const node = unwrap(declaration);
	if (node.type === "ObjectExpression") return node;
	if (node.type !== "CallExpression" || node.callee.type !== "Identifier" || node.callee.name !== "defineConfig")
		return;
	const [arg] = node.arguments;
	if (node.arguments.length !== 1 || !arg || arg.type === "SpreadElement" || arg.type === "ArgumentPlaceholder") return;
	const value = unwrap(arg);
	return value.type === "ObjectExpression" ? value : undefined;
}

/** 객체 뒤쪽에서 실제 name 값을 정하는 속성을 찾는다. 그보다 뒤에 동적 키나 펼침이 있으면 판정할 수 없다. */
function siteName(object: ObjectLiteral) {
	for (let i = object.properties.length - 1; i >= 0; i--) {
		const prop = object.properties[i];
		if (prop.type === "SpreadElement" || prop.computed) return;
		const key = prop.key;
		if ((key.type === "Identifier" && key.name === "name") || (key.type === "StringLiteral" && key.value === "name")) {
			return prop.type === "ObjectProperty" && prop.value.type === "StringLiteral" ? prop.value : undefined;
		}
	}
}

function notEditable(): MontiError {
	return new MontiError("BAD_REQUEST", "설정 파일에서 글자 그대로 적힌 사이트 이름을 찾을 수 없다");
}

/** 모듈을 실행하지 않고 사이트 이름의 문자열 범위만 바꾼다. 파서는 개발 서버에서 이름을 쓸 때만 필요하다. */
export async function configWithName(text: string, name: string): Promise<string> {
	const { parse } = await import("@babel/parser");
	let file: ParseResult;
	try {
		file = parse(text, { sourceType: "module", plugins: ["typescript"] });
	} catch (error) {
		if (error instanceof SyntaxError) throw notEditable();
		throw error;
	}
	const exported = file.program.body.find((statement) => statement.type === "ExportDefaultDeclaration");
	const object = exported && exportedObject(exported.declaration);
	const value = object && siteName(object);
	if (value?.start == null || value.end == null) throw notEditable();
	return text.slice(0, value.start) + JSON.stringify(name) + text.slice(value.end);
}
