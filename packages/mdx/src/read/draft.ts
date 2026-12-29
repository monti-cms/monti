import type { Block, Doc } from "@monti-cms/core";
import { KEPT, KEPT_HTML } from "../constants.ts";
import type { KeptBlock } from "../types.ts";

/** `id`를 아직 붙이지 않은 블록. 각주만 참조와 잇는 `id`를 먼저 갖는다. */
export interface Draft extends Omit<Block, "id" | "children"> {
	id?: string;
	children?: Draft[];
}

/** 원문을 그대로 담는 보존 블록. */
export function keptDraft(kind: KeptBlock["kind"], raw: string): Draft {
	return {
		type: "codeBlock",
		attrs: { language: kind === "html" ? KEPT_HTML : KEPT, kept: true },
		content: [{ type: "text", text: raw }],
	};
}

function collectIds(drafts: readonly Draft[], ids: Set<string>): Set<string> {
	for (const { id, children = [] } of drafts) {
		if (id !== undefined) ids.add(id);
		collectIds(children, ids);
	}
	return ids;
}

/** 문서 순서대로 `b1`, `b2`, …를 붙인다. 각주가 쓰는 `id`는 건너뛴다. */
export function finishDrafts(drafts: readonly Draft[]): Doc {
	const taken = collectIds(drafts, new Set());
	let count = 0;
	const nextId = (): string => {
		do count += 1;
		while (taken.has(`b${count}`));
		return `b${count}`;
	};
	const finish = ({ id = nextId(), type, attrs, content, children }: Draft): Block => ({
		id,
		type,
		...(attrs && Object.keys(attrs).length > 0 ? { attrs } : {}),
		...(content ? { content } : {}),
		...(children ? { children: children.map(finish) } : {}),
	});
	return { blocks: drafts.map(finish) };
}
