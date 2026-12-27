import { diffWords } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { blockKey } from "../model/diff.ts";

// 두 본문을 달라진 곳이 표시된 문서 하나로 합친다. 글은 낱말마다 `CHANGE_MARK`를, 그림 · 표 · 코드처럼 글 속에 표시할 수 없는
// 블록은 통째로 `CHANGE_BLOCK`을 두른다. 제목 · 목록 같은 모양과 서식은 그대로 남아 원래 문서처럼 읽힌다.

export type Change = "added" | "removed";

export const CHANGE_MARK = "revisionChangeMark";
export const CHANGE_BLOCK = "revisionChangeBlock";

type Inline = NonNullable<Block["content"]>[number];

/** 비교하는 동안 각주 표시 하나가 차지하는 글자. */
const REFERENCE = "\uFFFC";

const inlineChars = (inline: Inline) =>
	inline.type === "text" ? inline.text : inline.type === "hardBreak" ? "\n" : REFERENCE;

const charsOf = (content: readonly Inline[]) => content.map(inlineChars).join("");

/** `from`부터 `to` 앞까지의 글자를 서식째 잘라 낸다. */
function sliceInlines(content: readonly Inline[], from: number, to: number): Inline[] {
	let at = 0;
	return content.flatMap((inline) => {
		const chars = inlineChars(inline);
		const [start, end] = [Math.max(from - at, 0), Math.min(to - at, chars.length)];
		at += chars.length;
		if (start >= end) return [];
		return [inline.type === "text" ? { ...inline, text: chars.slice(start, end) } : inline];
	});
}

const marked = (content: readonly Inline[], change: Change): Inline[] =>
	content.map((inline) =>
		inline.type === "text" ? { ...inline, marks: [{ type: CHANGE_MARK, change }, ...(inline.marks ?? [])] } : inline,
	);

/** 두 글을 낱말마다 섞는다. 서식만 바뀌었거나 남은 글이 없으면 섞어도 읽히지 않으므로 `null`이다. */
function mergeInlines(before: readonly Inline[], after: readonly Inline[]): Inline[] | null {
	const parts = diffWords(charsOf(before), charsOf(after));
	if (!parts.some(({ change }) => change) || !parts.some(({ change, text }) => !change && text.trim())) return null;
	let [was, now] = [0, 0];
	return parts.flatMap(({ text, change }) => {
		const { length } = text;
		if (change === "removed") {
			was += length;
			return marked(sliceInlines(before, was - length, was), change);
		}
		now += length;
		if (change === "added") return marked(sliceInlines(after, now - length, now), change);
		was += length;
		return sliceInlines(after, now - length, now);
	});
}

/** 글 속에 표시할 수 있는 블록인지. 코드는 서식 없는 글 한 덩이로 그려져 안쪽에 표시할 수 없다. */
const holdsText = (block: Block): block is Block & { content: Inline[] } =>
	block.content !== undefined && block.type !== "codeBlock";

/** 통째로 더하거나 빠진 블록. */
function wholeBlock(block: Block, change: Change): Block {
	if (holdsText(block)) return { ...block, content: marked(block.content, change) };
	if (block.children) return { ...block, children: block.children.map((child) => wholeBlock(child, change)) };
	return { id: block.id, type: CHANGE_BLOCK, attrs: { change }, children: [block] };
}

/** 자리가 같은 두 블록. 합칠 수 없으면 빠진 블록 아래에 더한 블록을 둔다. */
function mergePair(was: Block, now: Block): Block[] {
	if (was.type === now.type && holdsText(was) && holdsText(now)) {
		const content = mergeInlines(was.content, now.content);
		if (content) return [{ ...now, content }];
		// 각주는 번호 하나에 블록 하나만 그려진다.
		if (now.type === "footnote") {
			return [{ ...now, content: [...marked(was.content, "removed"), ...marked(now.content, "added")] }];
		}
	} else if (was.type === now.type && was.children && now.children) {
		return [{ ...now, children: mergeBlocks(was.children, now.children) }];
	}
	return [wholeBlock(was, "removed"), wholeBlock(now, "added")];
}

/** 같은 블록 사이에 낀 달라진 구간. id가 같은 블록끼리, 없으면 놓인 차례로 짝짓는다. */
function mergeGap(before: readonly Block[], after: readonly Block[]): Block[] {
	const out: Block[] = [];
	let [i, j] = [0, 0];
	while (i < before.length && j < after.length) {
		const [was, now] = [before[i] as Block, after[j] as Block];
		if (was.id !== now.id && after.slice(j).some(({ id }) => id === was.id)) {
			out.push(wholeBlock(now, "added"));
			j++;
		} else if (was.id !== now.id && before.slice(i).some(({ id }) => id === now.id)) {
			out.push(wholeBlock(was, "removed"));
			i++;
		} else {
			out.push(...mergePair(was, now));
			i++;
			j++;
		}
	}
	return [
		...out,
		...before.slice(i).map((block) => wholeBlock(block, "removed")),
		...after.slice(j).map((block) => wholeBlock(block, "added")),
	];
}

/** 두 목록에 차례대로 함께 있는 가장 긴 줄의 자리들. */
function commonPairs(a: readonly string[], b: readonly string[]): [number, number][] {
	const lengths = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	const at = (i: number, j: number) => lengths[i]?.[j] ?? 0;
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			(lengths[i] as number[])[j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
		}
	}
	const pairs: [number, number][] = [];
	let [i, j] = [0, 0];
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) pairs.push([i++, j++]);
		else if (at(i + 1, j) >= at(i, j + 1)) i++;
		else j++;
	}
	return pairs;
}

function mergeBlocks(before: readonly Block[], after: readonly Block[]): Block[] {
	const out: Block[] = [];
	let [i, j] = [0, 0];
	for (const [was, now] of commonPairs(before.map(blockKey), after.map(blockKey))) {
		out.push(...mergeGap(before.slice(i, was), after.slice(j, now)), after[now] as Block);
		[i, j] = [was + 1, now + 1];
	}
	return [...out, ...mergeGap(before.slice(i), after.slice(j))];
}

/** `before`에서 `after`로 바뀐 곳이 표시된 본문. */
export const mergeDocs = (before: Doc | undefined, after: Doc): Doc => ({
	blocks: mergeBlocks(before?.blocks ?? [], after.blocks),
});
