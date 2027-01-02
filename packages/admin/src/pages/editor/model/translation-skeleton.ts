import type { BlockDefinition } from "@monti-cms/core";
import type { Block, Doc } from "../../../data/types.ts";
import { cellText, plainText, rowsOf } from "../../../entities/entry/model/blocks.ts";
import { type HoldsOf, holdsIn, unitsIn } from "../../../shared/lib/block-holds.ts";
import { isBuiltInBlock } from "./block-registry.ts";
import { comparableText } from "./source-doc.ts";

// 새 번역을 시작할 때 원문 본문으로 깔아 둘 골격 문서. 옮길 글이 없는 블록은 그대로 베껴 바로 잇고, 글 블록은 비워 두고
// 원문 글을 자리 표시로 보이다가 번역을 쓰고 저장하면 잇는다.

/** 빈 번역 블록에 보일 원문. 글 블록은 `text`, 표는 칸마다의 `cells`다. */
export interface BlockPlaceholder {
	sourceId: string;
	text?: string;
	cells?: string[][];
}

/** 번역 블록 `id`마다 아직 잇지 않은 원문 블록과 그 자리 표시. */
export type PendingLinks = Record<string, BlockPlaceholder>;

export interface TranslationSkeleton {
	doc: Doc;
	/** 그대로 베껴 바로 이을 `[원문 블록 id, 번역 블록 id]`. */
	immediateLinks: [sourceId: string, targetId: string][];
	pendingLinks: PendingLinks;
}

interface SkeletonOptions {
	makeId?: () => string;
	/** 그림 · 파일 블록을 빼고 만든다(원문이 가리키는 미디어를 쓸 수 없을 때). */
	skipMedia?: boolean;
	/** 사이트가 등록한 맞춤 블록 정의. */
	blocks?: readonly BlockDefinition[];
}

interface Build {
	fresh: () => string;
	skipMedia: boolean;
	holdsOf: HoldsOf;
	immediateLinks: [string, string][];
	pendingLinks: PendingLinks;
}

/** 원문 블록과 겹치지 않는 새 `id`를 내는 함수. */
function idIssuer(source: Doc, makeId: () => string): () => string {
	const taken = new Set<string>();
	const collect = (blocks: readonly Block[]) => {
		for (const block of blocks) {
			taken.add(block.id);
			collect(block.children ?? []);
		}
	};
	collect(source.blocks);
	return () => {
		let id = makeId();
		while (taken.has(id)) id = makeId();
		taken.add(id);
		return id;
	};
}

function emptyText(block: Block, build: Build): Block {
	const id = build.fresh();
	build.pendingLinks[id] = { sourceId: block.id, text: plainText(block.content ?? []) };
	return { id, type: block.type, ...(block.attrs ? { attrs: structuredClone(block.attrs) } : {}), content: [] };
}

function emptyTable(block: Block, build: Build): Block {
	const id = build.fresh();
	const rows = rowsOf(block);
	build.pendingLinks[id] = { sourceId: block.id, cells: rows.map((row) => row.map(cellText)) };
	const attrs = { ...structuredClone(block.attrs), rows: rows.map((row) => row.map(() => [])) };
	return { id, type: "table", attrs };
}

/** 그대로 베낀 블록. 안쪽 블록도 새 `id`를 받는다. */
function copied(block: Block, build: Build): Block {
	const renew = (from: Block): Block => ({
		...from,
		id: build.fresh(),
		...(from.children ? { children: from.children.map(renew) } : {}),
	});
	const copy = renew(structuredClone(block));
	build.immediateLinks.push([block.id, copy.id]);
	return copy;
}

/** 품은 블록을 하나씩 바꾼 블록. 담을 것이 없는 내장 블록은 빼고, 맞춤 블록은 비어 있어도 구조와 속성을 지킨다. */
function container(block: Block, build: Build): Block[] {
	const id = build.fresh();
	const children = (block.children ?? []).flatMap((child) => skeletonOf(child, build));
	if (children.length === 0 && isBuiltInBlock(block.type)) return [];
	return [{ id, type: block.type, ...(block.attrs ? { attrs: structuredClone(block.attrs) } : {}), children }];
}

function skeletonOf(block: Block, build: Build): Block[] {
	if (block.type === "divider") {
		return [{ id: build.fresh(), type: "divider", ...(block.attrs ? { attrs: structuredClone(block.attrs) } : {}) }];
	}
	const holds = build.holdsOf(block.type);
	if (holds === "blocks") return container(block, build);
	// 코드는 옮길 글이 아니라 그대로 베낀다.
	if (holds === "text" && block.type !== "codeBlock") return [emptyText(block, build)];
	if (block.type === "table") return [emptyTable(block, build)];
	if ((block.type === "image" || block.type === "file") && build.skipMedia) return [];
	return [copied(block, build)];
}

/** 원문 본문으로 번역 시작용 골격 문서와, 바로 이을 쌍 · 저장 뒤 이을 쌍을 만든다. */
export function buildTranslationSkeleton(sourceBody: Doc, options: SkeletonOptions = {}): TranslationSkeleton {
	const build: Build = {
		fresh: idIssuer(sourceBody, options.makeId ?? (() => crypto.randomUUID())),
		skipMedia: options.skipMedia ?? false,
		holdsOf: holdsIn(options.blocks),
		immediateLinks: [],
		pendingLinks: {},
	};
	const blocks = sourceBody.blocks.flatMap((block) => skeletonOf(block, build));
	return { doc: { blocks }, immediateLinks: build.immediateLinks, pendingLinks: build.pendingLinks };
}

/** 블록에 쓴 글이 있는지(표는 칸마다 본다). */
export const hasBlockContent = (block: Block): boolean => comparableText(block).length > 0;

/** 번역 블록으로 이을 수 있는 블록 `id`: 컨테이너와 구분선을 뺀 말단 블록. `blocks`는 사이트가 등록한 맞춤 블록 정의다. */
export const linkableUnitIds = (doc: Doc | undefined, blocks?: readonly BlockDefinition[]): ReadonlySet<string> =>
	new Set(unitsIn(doc?.blocks ?? [], holdsIn(blocks)).map(({ id }) => id));
