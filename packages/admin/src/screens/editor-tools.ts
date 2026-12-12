import type { Block } from "@monti-cms/core";

// 편집기 도구 목록(서식 막대 · / 블록 메뉴)의 단일 정의.
// `FloatingFormatBar`, `SlashBlockMenu`, `설정 → 관리자`의 편집기 도구 커스터마이저가 모두 이 목록을 공유한다.

export type FormatToolId = "block" | "bold" | "italic" | "underline" | "strike" | "code" | "link" | "ai";

export const FORMAT_TOOL_IDS: readonly FormatToolId[] = [
	"block",
	"bold",
	"italic",
	"underline",
	"strike",
	"code",
	"link",
	"ai",
];

export type BlockToolId =
	| "paragraph"
	| "h1"
	| "h2"
	| "h3"
	| "bulletList"
	| "orderedList"
	| "quote"
	| "codeBlock"
	| "divider"
	| "image";

export const BLOCK_TOOL_IDS: readonly BlockToolId[] = [
	"paragraph",
	"h1",
	"h2",
	"h3",
	"bulletList",
	"orderedList",
	"quote",
	"codeBlock",
	"divider",
	"image",
];

/** 저장된 차례·숨김 설정을 기본 목록과 합쳐 정리한다. */
export function resolveTools<T extends string>(
	defaults: readonly T[],
	pref: { order: readonly string[]; hidden: readonly string[] },
): { ordered: T[]; hidden: Set<T>; visible: T[] } {
	const allowed = new Set<string>(defaults);
	const ordered: T[] = [];
	const seen = new Set<string>();
	for (const id of pref.order) {
		if (allowed.has(id) && !seen.has(id)) {
			ordered.push(id as T);
			seen.add(id);
		}
	}
	for (const id of defaults) {
		if (!seen.has(id)) ordered.push(id);
	}
	const hidden = new Set<T>(pref.hidden.filter((id): id is T => allowed.has(id)));
	const visible = ordered.filter((id) => !hidden.has(id));
	return { ordered, hidden, visible };
}

/** `/ 블록 메뉴`에서 고른 종류에 맞는 Monti `Block`을 만든다. */
export function createBlock(kind: BlockToolId, text = "", mediaId?: string): Block {
	const id = `b-${crypto.randomUUID().slice(0, 8)}`;
	const content = text ? [{ type: "text" as const, text }] : [];
	if (kind === "paragraph") return { id, type: "paragraph", content };
	if (kind === "h1" || kind === "h2" || kind === "h3") {
		return { id, type: "heading", attrs: { level: Number(kind.slice(1)) }, content };
	}
	if (kind === "bulletList" || kind === "orderedList") {
		return {
			id,
			type: kind,
			children: [
				{
					id: `${id}-li`,
					type: "listItem",
					children: [{ id: `${id}-p`, type: "paragraph", content }],
				},
			],
		};
	}
	if (kind === "quote") {
		return {
			id,
			type: "quote",
			children: [{ id: `${id}-p`, type: "paragraph", content }],
		};
	}
	if (kind === "codeBlock") {
		return { id, type: "codeBlock", attrs: { language: "ts" }, content };
	}
	if (kind === "divider") {
		return { id, type: "divider" };
	}
	return {
		id,
		type: "image",
		attrs: mediaId ? { mediaId, alt: text } : { alt: text },
	};
}

/** 문서 전체 글자 수(공백 포함 본문 텍스트 길이). */
export function countDocChars(blocks: readonly Block[]): number {
	let count = 0;
	const walk = (list: readonly Block[]) => {
		for (const block of list) {
			for (const node of block.content ?? []) {
				if (node.type === "text") count += node.text.length;
			}
			if (block.children) walk(block.children);
		}
	};
	walk(blocks);
	return count;
}
