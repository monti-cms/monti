import { isValidElement, type ReactElement, type ReactNode } from "react";

type AnyElement = ReactElement<Record<string, unknown> & { children?: ReactNode }>;

/** 컴포넌트가 돌려준 트리의 요소들을 문서 순서로 펼친다. 자식 컴포넌트는 부르지 않는다. */
export function elementsOf(node: ReactNode): AnyElement[] {
	if (Array.isArray(node)) return node.flatMap(elementsOf);
	if (!isValidElement<AnyElement["props"]>(node)) return [];
	return [node, ...elementsOf(node.props.children)];
}
