import type { Code, FootnoteDefinition, Heading, PhrasingContent, RootContent, Table } from "mdast";
import { MAX_TABLE_CELLS } from "../constants.ts";
import { InputError } from "../input-error.ts";
import type { KeptBlock } from "../types.ts";
import { footnoteId, type ReadContext } from "./context.ts";
import type { Draft } from "./draft.ts";
import { type InlineResult, LINE_BREAK, markUnread, readChildren } from "./inline.ts";

/** 블록을 담지 않는 블록. 읽을 수 없으면 원문의 종류를 돌려주고, 부른 쪽이 원문으로 보존한다. */
export type LeafResult = Draft | KeptBlock["kind"];

export function readHeading(context: ReadContext, node: Heading): LeafResult {
	const { content, unread } = readChildren(context, node.children);
	return unread ?? { type: "heading", attrs: { level: node.depth }, content };
}

export function readCode({ value, lang, meta }: Code): Draft {
	return {
		type: "codeBlock",
		attrs: { ...(lang ? { language: lang } : {}), ...(meta ? { meta } : {}) },
		content: value === "" ? [] : [{ type: "text", text: value }],
	};
}

const columnsOf = (table: Table): number => table.children[0]?.children.length ?? 0;

/** 머리글이 넓고 행이 많으면 짧은 글도 채울 빈칸이 끝없이 는다. 채우기 전에 글 전체의 칸을 센다. */
export function assertTableCells(tables: readonly Table[]): void {
	const cells = tables.reduce((total, table) => total + columnsOf(table) * table.children.length, 0);
	if (cells > MAX_TABLE_CELLS) throw new InputError(`표의 칸은 모두 ${MAX_TABLE_CELLS}개를 넘을 수 없다`);
}

/** 모든 행의 칸 수를 머리글 행에 맞춘다. */
export function readTable(context: ReadContext, node: Table): LeafResult {
	const total: InlineResult = { content: [] };
	const rows = node.children.map((row) =>
		Array.from({ length: columnsOf(node) }, (_, index) => {
			const { content, unread } = readChildren(context, row.children[index]?.children ?? []);
			markUnread(total, unread);
			return content;
		}),
	);
	return total.unread ?? { type: "table", attrs: { header: true, rows } };
}

/** 글로 읽을 수 있는 블록의 인라인. `<br />`만 있는 줄은 문단이 아니라 HTML로 읽힌다. */
function inlinesOf(node: RootContent): PhrasingContent[] | undefined {
	if (node.type === "html" && LINE_BREAK.test(node.value)) return [node];
	return node.type === "paragraph" ? node.children : undefined;
}

/** 각주는 글만 담으므로 문단들을 줄바꿈으로 잇는다. 다른 블록이 있거나 이름이 겹치는 정의는 읽지 않는다. */
export function readFootnote(context: ReadContext, node: FootnoteDefinition): LeafResult {
	const total: InlineResult = { content: [] };
	if (context.footnotes.get(node.identifier) !== node) return "mdx";
	for (const [index, child] of node.children.entries()) {
		const inline = inlinesOf(child);
		if (!inline) return "mdx";
		const { content, unread } = readChildren(context, inline);
		markUnread(total, unread);
		if (index > 0) total.content.push({ type: "hardBreak" });
		total.content.push(...content);
	}
	return total.unread ?? { type: "footnote", id: footnoteId(context, node.identifier), content: total.content };
}
