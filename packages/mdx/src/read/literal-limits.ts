import { assertNoNul, assertValueDepth } from "../values.ts";

interface Syntax {
	type: string;
}

interface Place {
	node: Syntax;
	objects: number;
	arrays: number;
}

const isSyntax = (value: unknown): value is Syntax =>
	typeof value === "object" && value !== null && "type" in value && typeof value.type === "string";

/** 문자열 · JSX 글 · 템플릿 조각의 이스케이프를 푼 글자. */
function textOf(node: Syntax): string {
	const value = "value" in node ? node.value : undefined;
	if (typeof value === "string") return value;
	const cooked = typeof value === "object" && value !== null && "cooked" in value ? value.cooked : undefined;
	return typeof cooked === "string" ? cooked : "";
}

/**
 * JSX 속성 하나의 어느 리터럴에도 NUL 문자와 64단계를 넘는 중첩이 없는지 확인한다. 동적 표현식은 값으로 풀지 않고 원문으로
 * 보존하므로, 값이 아니라 문법 트리를 본다.
 */
export function assertSafeLiterals(attribute: Syntax): void {
	// 속성들을 담은 객체가 1단계다.
	const rest: Place[] = [{ node: attribute, objects: 1, arrays: 0 }];
	for (let place = rest.pop(); place; place = rest.pop()) {
		const { node } = place;
		const objects = place.objects + (node.type === "ObjectExpression" ? 1 : 0);
		const arrays = place.arrays + (node.type === "ArrayExpression" ? 1 : 0);
		assertValueDepth(objects, arrays);
		assertNoNul(textOf(node));
		const children = Object.values(node).flat().filter(isSyntax);
		rest.push(...children.map((child) => ({ node: child, objects, arrays })));
	}
}
