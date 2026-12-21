import type { ReadContext } from "../../engine/types";
import type { Block, BlockDefinition, Doc } from "../../rich-text/types";
import { blockDefinitions } from "../../rich-text/validate-doc";

/**
 * 본문에서 상태를 갖는 블록들, 읽는 순서로: 깊이와 관계없이 글자나 내용을 직접 품는 블록 모두. 컨테이너 블록
 * (`holds: "blocks"`)은 상태를 갖지 않고 안에 든 블록이 각자 가지며, 구분선(`divider`)도 상태를 갖지 않는다.
 */
export function bodyUnits(ctx: ReadContext, body: Doc | undefined): Block[] {
	return unitsOf(body?.blocks ?? [], blockDefinitions(ctx.config));
}

function unitsOf(blocks: Block[], definitions: Map<string, BlockDefinition>): Block[] {
	return blocks.flatMap((block) => {
		if (block.type === "divider") return [];
		return definitions.get(block.type)?.holds === "blocks" ? unitsOf(block.children ?? [], definitions) : [block];
	});
}

/** 본문에서 상태를 갖는 블록(컨테이너 블록과 구분선 제외)의 `id`. */
export function unitIds(ctx: ReadContext, body: Doc | undefined): Set<string> {
	return new Set(bodyUnits(ctx, body).map((block) => block.id));
}
