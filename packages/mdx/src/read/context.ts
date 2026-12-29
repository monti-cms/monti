import type { BlockDefinition, MarkDefinition } from "@monti-cms/core";
import type { FootnoteDefinition, Nodes, Root, Table } from "mdast";
import { InputError } from "../input-error.ts";
import { componentName } from "../names.ts";
import type { ReadMarkdownOptions } from "../types.ts";
import type { Span } from "./parse.ts";

/** 내장 외부 파일의 JSX 태그와 지시자 이름. */
export const FILE_TAG = "File";
export const FILE_TYPE = "file";

/** 변환하는 동안 바뀌지 않는 것. */
export interface ReadContext {
	source: string;
	blocks: ReadonlyMap<string, BlockDefinition>;
	marks: ReadonlyMap<string, MarkDefinition>;
	/** JSX 태그 이름 → 커스텀 블록 · 마크. */
	blockTags: ReadonlyMap<string, BlockDefinition>;
	markTags: ReadonlyMap<string, MarkDefinition>;
	/** 참조 이름 → 주소(`[docs]: https://...`). */
	links: ReadonlyMap<string, { url: string; title?: string | null }>;
	/** 각주 이름 → 각주의 정의. */
	footnotes: ReadonlyMap<string, FootnoteDefinition>;
	/** 어디에 있든 문서의 모든 표. */
	tables: readonly Table[];
	/** 지시자의 `[…]` 안인지. */
	isLabel?: boolean;
}

/** 블록이 놓이는 자리. 최상위 블록이 1단계다. */
export interface Place {
	depth: number;
	/** 이 자리의 줄이 시작하는 칸(1부터). */
	column: number;
	/** 여러 줄 원문에서 컨테이너의 줄 머리(`> `, 목록의 들여쓰기)를 뗀다. */
	unindent: (line: string) => string;
}

/** `type`이 다른 정의가 한 태그 이름으로 겹치면 어느 것을 읽을지 알 수 없어 거절한다. */
function byTag<T extends { type: string }>(definitions: readonly T[]): Map<string, T> {
	const tags = new Map<string, T>();
	for (const definition of definitions) {
		const tag = componentName(definition.type);
		const other = tags.get(tag);
		if (other && other.type !== definition.type) throw new InputError(`JSX 태그 이름 <${tag}>이 겹친다`);
		tags.set(tag, definition);
	}
	return tags;
}

const byType = <T extends { type: string }>(definitions: readonly T[]): Map<string, T> =>
	new Map(definitions.map((definition) => [definition.type, definition]));

/** 정의(`[docs]: ...`)와 각주, 표를 문서 전체에서 모은다. 같은 이름은 먼저 적은 것이 이긴다. */
function collect(root: Root): Pick<ReadContext, "links" | "footnotes" | "tables"> {
	const links = new Map<string, { url: string; title?: string | null }>();
	const footnotes = new Map<string, FootnoteDefinition>();
	const tables: Table[] = [];
	const rest: Nodes[] = [root];
	for (let node = rest.pop(); node; node = rest.pop()) {
		if (node.type === "definition" && !links.has(node.identifier)) links.set(node.identifier, node);
		if (node.type === "footnoteDefinition" && !footnotes.has(node.identifier)) footnotes.set(node.identifier, node);
		if (node.type === "table") tables.push(node);
		if ("children" in node) for (const child of node.children.toReversed()) rest.push(child);
	}
	return { links, footnotes, tables };
}

export function createContext(source: string, root: Root, options: ReadMarkdownOptions): ReadContext {
	const { blocks = [], marks = [] } = options;
	const blockTags = byTag(blocks);
	const file = blockTags.get(FILE_TAG);
	if (file && file.type !== FILE_TYPE) throw new InputError(`내장 JSX 태그 <${FILE_TAG}>과 이름이 겹친다`);
	return {
		source,
		blocks: byType(blocks),
		marks: byType(marks),
		blockTags,
		markTags: byTag(marks),
		...collect(root),
	};
}

/** 범위의 원문. 둘째 줄부터 컨테이너의 줄 머리를 뗀다. */
export function sourceAt(context: ReadContext, { start, end }: Span, place: Place): string {
	const [first = "", ...rest] = context.source.slice(start, end).split("\n");
	return [first, ...rest.map(place.unindent)].join("\n");
}

/** 각주 블록의 `id`. 참조와 정의가 같은 값을 쓴다. */
export function footnoteId(context: ReadContext, identifier: string): string {
	return context.footnotes.get(identifier)?.label ?? identifier;
}
