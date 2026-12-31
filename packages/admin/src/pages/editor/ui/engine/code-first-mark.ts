import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { AddMarkStep, type Step } from "@tiptap/pm/transform";
import type { Block } from "../../../../data/types.ts";
import type { EditorCodeBlockConfig } from "../../../../shared/lib/editor-code-block.ts";
import { nodeToBlock } from "../../model/doc-adapter.ts";
import { codeMarkTypes, type MarkRegistry } from "../../model/mark-registry.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { type CodeSpot, codeSpotOf, isWritable, rewriteCode, SKIP_CODE_TRACK } from "./code-rewrite.ts";

// 마크가 없던 코드 블록에 서식 막대나 단축키로 처음 마크를 걸면 `codeEditor.onFirstMark`에 알리고, 돌려받은 글과 속성을 적는다.

export type OnFirstMark = NonNullable<EditorCodeBlockConfig["onFirstMark"]>;

/** 이 단계가 마크 없는 코드 블록에 마크를 걸었으면 그 블록의 자리. */
function firstMarkOf(step: Step, doc: ProseMirrorNode): number[] {
	if (!(step instanceof AddMarkStep)) return [];
	const $from = doc.resolve(step.from);
	const isPlainCode =
		$from.parent.type.name === "codeBlock" && $from.parent.children.every(({ marks }) => marks.length === 0);
	return isPlainCode ? [$from.before()] : [];
}

/** 처음 마크가 걸린 코드 블록들의 지금 자리. 앞의 것을 고쳐도 자리가 밀리지 않게 뒤에 있는 것부터다. */
function firstMarked(transactions: readonly Transaction[]): number[] {
	let found: number[] = [];
	for (const tr of transactions) {
		tr.steps.forEach((step, index) => {
			if (!tr.getMeta(SKIP_CODE_TRACK)) found.push(...firstMarkOf(step, tr.docs[index] as ProseMirrorNode));
			found = found.flatMap((at) => {
				const { pos, deleted } = step.getMap().mapResult(at);
				return deleted ? [] : [pos];
			});
		});
	}
	return [...new Set(found)].sort((a, b) => b - a);
}

/** 사이트의 함수가 돌려준 글과 속성을 적는다. 부르거나 값을 읽다가 오류가 나면 마크만 남긴다. */
function settle(tr: Transaction, spot: CodeSpot, onFirstMark: OnFirstMark, marks: MarkRegistry): void {
	try {
		const block = nodeToBlock(spot.node.toJSON() as TiptapNode) as Block;
		const next = onFirstMark({ block, allowedCodeMarks: codeMarkTypes(marks) });
		// 적기 전에 한 번에 읽어 둔다. 적는 중에 읽다가 오류가 나면 반만 적힌다.
		if (next && isWritable(spot, next, marks)) rewriteCode(tr, spot, structuredClone(next), marks);
	} catch {}
}

export function settleFirstMarks(
	tr: Transaction,
	transactions: readonly Transaction[],
	onFirstMark: OnFirstMark,
	marks: MarkRegistry,
): void {
	for (const pos of firstMarked(transactions)) {
		const spot = codeSpotOf(tr, pos);
		if (spot) settle(tr, spot, onFirstMark, marks);
	}
}
