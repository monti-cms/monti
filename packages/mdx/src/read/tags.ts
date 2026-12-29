import type { Nodes, RootContent } from "mdast";
import type { Tag } from "./literal.ts";
import { type Span, spanOf } from "./parse.ts";

/** 여는 태그와 닫는 태그가 맞은 요소 하나. 스스로 닫는 태그도 자식 없는 요소다. */
export interface Element extends Span {
	type: "element";
	tag: Tag;
	children: Item[];
	/** 줄 전체를 태그로만 채운 블록 자리에서 열렸는지. 아니면 문단 안에서 열린 것이고 자식은 인라인이다. */
	isBlock: boolean;
}

export type Item = RootContent | Element;

/** 내장 인라인 HTML 태그. 속성이 있으면 원문에서 잃는 것이 생기므로 마크로 읽지 않는다. */
const INLINE_HTML = /^<(\/?)(u|sup|sub)>$/;

function tagOf(node: Nodes): Tag | undefined {
	if (node.type === "jsxTag") return node.tag;
	const html = node.type === "html" ? INLINE_HTML.exec(node.value) : null;
	if (!html) return undefined;
	return { name: html[2] ?? "", kind: html[1] ? "close" : "open", attrs: {}, isDynamic: false };
}

/** 여는 태그의 자리 → 짝이 되는 닫는 태그의 자리. 짝이 없는 태그는 담지 않는다. */
function matchTags(tags: readonly (Tag | undefined)[]): Map<number, number> {
	const pairs = new Map<number, number>();
	const open: number[] = [];
	const waiting = new Map<string, number>();
	const count = (name: string, change: number) => waiting.set(name, (waiting.get(name) ?? 0) + change);
	for (const [index, tag] of tags.entries()) {
		if (tag?.kind === "open") {
			open.push(index);
			count(tag.name, 1);
		}
		if (tag?.kind !== "close" || !waiting.get(tag.name)) continue;
		for (let start = open.pop(); start !== undefined; start = open.pop()) {
			const name = tags[start]?.name ?? "";
			count(name, -1);
			if (name === tag.name) {
				pairs.set(start, index);
				break;
			}
		}
	}
	return pairs;
}

/** 형제 노드들에서 짝이 맞는 태그를 요소로 묶는다. 짝이 없는 태그는 노드 그대로 남는다. */
export function pairTags(nodes: readonly RootContent[]): Item[] {
	const tags = nodes.map(tagOf);
	const pairs = matchTags(tags);
	const itemsIn = (from: number, to: number): Item[] => {
		const items: Item[] = [];
		for (let index = from; index < to; index += 1) {
			const node = nodes[index] as RootContent;
			const tag = tags[index];
			const close = tag?.kind === "void" ? index : pairs.get(index);
			if (!tag || close === undefined) {
				items.push(node);
				continue;
			}
			items.push({
				type: "element",
				tag,
				start: spanOf(node).start,
				end: spanOf(nodes[close] as RootContent).end,
				children: itemsIn(index + 1, close),
				isBlock: node.type === "jsxTag" && node.isBlock,
			});
			index = close;
		}
		return items;
	};
	return itemsIn(0, nodes.length);
}

export function itemSpan(item: Item): Span {
	return item.type === "element" ? item : spanOf(item);
}

/** 공백뿐인 글. */
export function isBlankItem(item: Item): boolean {
	return item.type === "text" && item.value.trim() === "";
}
