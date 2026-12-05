import { z } from "zod";
import { isOperation } from "./operation";
import type { OperationSpec, ResourceTree } from "./types";

/** 조립한 리소스 트리에 있는 모든 Operation의 명세. `monti.spec()`과 공개 `specOf`가 함께 쓴다. */
export function specsOf(tree: ResourceTree): OperationSpec[] {
	return entriesOf(tree, "");
}

/**
 * `prefix` 아래의 각 Operation을 키 경로로 펼친다. `sensitive`는 민감한 작업에만 담는다. 입력 스키마는 입력 쪽
 * (`io: "input"`)을 쓴다: 객체 입력은 알 수 없는 키를 버리고 받으므로 `additionalProperties: false`를 넣지 않는다.
 */
function entriesOf(tree: ResourceTree, prefix: string): OperationSpec[] {
	return Object.entries(tree).flatMap(([key, node]) => {
		const name = prefix === "" ? key : `${prefix}.${key}`;
		if (!isOperation(node)) return entriesOf(node, name);
		const sensitive = node.sensitive === true ? { sensitive: true as const } : {};
		return [{ name, kind: node.kind, ...sensitive, input: z.toJSONSchema(node.input, { io: "input" }) }];
	});
}
