import type { Block } from "@monti-cms/core";
import type { CSSProperties, ReactNode } from "react";
import {
	BUILT_IN_BLOCK_TYPES,
	BUILT_IN_MARK_TYPES,
	BUILT_IN_VOID_BLOCKS,
	type FootnoteEntry,
	type FootnoteIndex,
} from "./footnotes";
import { normalizeLevel, plainTextOf } from "./heading";
import { type InlineRenderContext, renderInlines } from "./inlines";
import {
	componentOf,
	integerAtLeast,
	isFiniteNumber,
	isRecord,
	isSafeUrl,
	MAX_DEPTH,
	nonEmptyString,
	safeLanguage,
} from "./safe-url";
import type { BlockRenderProps, RenderComponents, RenderMedia } from "./types";

export interface BlockRenderContext {
	media: ReadonlyMap<string, RenderMedia>;
	components?: RenderComponents;
	headingIds: WeakMap<Block, string>;
	footnotes: FootnoteIndex;
	footnoteBackLabel: string;
}

function inlineCtx(ctx: BlockRenderContext, allowFootnotes: boolean): InlineRenderContext {
	return { components: ctx.components, footnotes: ctx.footnotes, allowFootnotes };
}

function resolveMedia(attrs: Record<string, unknown>, map: ReadonlyMap<string, RenderMedia>): RenderMedia | undefined {
	return typeof attrs.mediaId === "string" ? map.get(attrs.mediaId.toLowerCase()) : undefined;
}

function resolveMediaList(
	attrs: Record<string, unknown>,
	map: ReadonlyMap<string, RenderMedia>,
): RenderMedia[] | undefined {
	if (!Array.isArray(attrs.mediaIds)) return undefined;
	const list: RenderMedia[] = [];
	for (const id of attrs.mediaIds) {
		if (typeof id !== "string") continue;
		const found = map.get(id.toLowerCase());
		if (found) list.push(found);
	}
	return list;
}

/** 쓸 수 있는 정렬 값만 남긴다. */
function alignOf(value: unknown): "left" | "center" | "right" | undefined {
	return value === "left" || value === "center" || value === "right" ? value : undefined;
}

function renderHeading({ block, attrs, children, headingId, key }: BuiltInInput): ReactNode {
	const Tag = `h${normalizeLevel(block.attrs?.level)}` as const;
	return (
		<Tag key={key} id={headingId} data-align={alignOf(attrs.align)}>
			{children}
		</Tag>
	);
}

function renderCodeBlock(block: Block, text: string, key: string): ReactNode {
	const lang = safeLanguage(block.attrs?.language);
	return (
		<pre key={key}>
			<code className={lang ? `language-${lang}` : undefined}>{text}</code>
		</pre>
	);
}

function imageAlt(attrs: Record<string, unknown>): string {
	if (attrs.decorative === true) return "";
	return typeof attrs.alt === "string" ? attrs.alt : "";
}

function percentWidthStyle(value: unknown): CSSProperties | undefined {
	return isFiniteNumber(value) && value >= 1 && value <= 100 ? { width: `${value}%` } : undefined;
}

function renderImage(attrs: Record<string, unknown>, media: RenderMedia | undefined, key: string): ReactNode {
	const src = media?.url ?? (isSafeUrl(attrs.src) ? attrs.src : undefined);
	const caption = nonEmptyString(attrs.caption);
	const width = src ? integerAtLeast(media?.width, 1) : undefined;
	const height = src ? integerAtLeast(media?.height, 1) : undefined;
	return (
		<figure key={key} data-align={alignOf(attrs.align)} style={percentWidthStyle(attrs.widthPercent)}>
			<img src={src} alt={imageAlt(attrs)} width={width} height={height} />
			{caption ? <figcaption>{caption}</figcaption> : null}
		</figure>
	);
}

function renderFile(attrs: Record<string, unknown>, media: RenderMedia | undefined, key: string): ReactNode {
	const href = media?.url ?? (isSafeUrl(attrs.url) ? attrs.url : undefined);
	const filename = nonEmptyString(media?.filename);
	const label = nonEmptyString(attrs.label) ?? filename ?? href ?? "";
	const download = href ? (filename ?? true) : undefined;
	return (
		<div key={key} data-monti-file="">
			<a href={href} download={download}>
				{label}
			</a>
		</div>
	);
}

function renderTableRow(row: unknown[], isHeader: boolean, key: string, ctx: BlockRenderContext): ReactNode {
	const Cell = isHeader ? "th" : "td";
	const cells: ReactNode[] = [];
	for (let col = 0; col < row.length; col++) {
		const cellKey = `${key}-c${col}`;
		cells.push(<Cell key={cellKey}>{renderInlines(row[col], cellKey, inlineCtx(ctx, true))}</Cell>);
	}
	return <tr key={key}>{cells}</tr>;
}

function renderColgroup(colWidths: unknown, columnCount: number, key: string): ReactNode {
	if (!Array.isArray(colWidths) || colWidths.length !== columnCount) return null;
	const cols: ReactNode[] = [];
	for (let col = 0; col < columnCount; col++) {
		const width: unknown = colWidths[col];
		if (!isFiniteNumber(width) || width <= 0) return null;
		cols.push(<col key={`${key}-w${col}`} style={{ width: `${width}%` }} />);
	}
	return <colgroup>{cols}</colgroup>;
}

function renderTableSections(attrs: Record<string, unknown>, key: string, ctx: BlockRenderContext): ReactNode {
	if (!Array.isArray(attrs.rows)) return null;
	const rows = attrs.rows.filter(Array.isArray);
	if (rows.length === 0) return null;
	const hasHeader = attrs.header === true;
	const head = hasHeader ? <thead>{renderTableRow(rows[0], true, `${key}-h`, ctx)}</thead> : null;
	const bodyRows = hasHeader ? rows.slice(1) : rows;
	const body: ReactNode[] = [];
	for (let r = 0; r < bodyRows.length; r++) {
		body.push(renderTableRow(bodyRows[r], false, `${key}-r${r}`, ctx));
	}
	return (
		<>
			{renderColgroup(attrs.colWidths, rows[0].length, key)}
			{head}
			{body.length > 0 ? <tbody>{body}</tbody> : null}
		</>
	);
}

function renderListItem(
	attrs: Record<string, unknown>,
	children: ReactNode,
	inChecklist: boolean,
	key: string,
): ReactNode {
	if (!inChecklist) return <li key={key}>{children}</li>;
	const checked = attrs.checked === true;
	return (
		<li key={key} data-checked={checked ? "true" : "false"}>
			<input type="checkbox" disabled readOnly checked={checked} />
			{children}
		</li>
	);
}

interface BuiltInInput {
	block: Block;
	attrs: Record<string, unknown>;
	children: ReactNode;
	media: RenderMedia | undefined;
	headingId: string | undefined;
	inChecklist: boolean;
	key: string;
}

type BuiltInBlockRenderer = (input: BuiltInInput) => ReactNode;

function renderParagraph({ attrs, children, key }: BuiltInInput): ReactNode {
	return (
		<p key={key} data-align={alignOf(attrs.align)}>
			{children}
		</p>
	);
}

function renderBulletList({ children, key }: BuiltInInput): ReactNode {
	return <ul key={key}>{children}</ul>;
}

function renderOrderedList({ attrs, children, key }: BuiltInInput): ReactNode {
	return (
		<ol key={key} start={integerAtLeast(attrs.start, 2)}>
			{children}
		</ol>
	);
}

function renderChecklist({ children, key }: BuiltInInput): ReactNode {
	return (
		<ul key={key} data-monti-checklist="">
			{children}
		</ul>
	);
}

function renderQuote({ attrs, children, key }: BuiltInInput): ReactNode {
	return (
		<blockquote key={key} data-align={alignOf(attrs.align)}>
			{children}
		</blockquote>
	);
}

function renderDivider({ key }: BuiltInInput): ReactNode {
	return <hr key={key} />;
}

function renderTable({ children, key }: BuiltInInput): ReactNode {
	return children === null ? null : <table key={key}>{children}</table>;
}

const BUILT_IN_BLOCKS = new Map<string, BuiltInBlockRenderer>([
	["paragraph", renderParagraph],
	["heading", renderHeading],
	[
		"codeBlock",
		({ block, children, key }) => renderCodeBlock(block, typeof children === "string" ? children : "", key),
	],
	["bulletList", renderBulletList],
	["orderedList", renderOrderedList],
	["checklist", renderChecklist],
	["listItem", ({ attrs, children, inChecklist, key }) => renderListItem(attrs, children, inChecklist, key)],
	["quote", renderQuote],
	["divider", renderDivider],
	["image", ({ attrs, media, key }) => renderImage(attrs, media, key)],
	["file", ({ attrs, media, key }) => renderFile(attrs, media, key)],
	["table", renderTable],
]);

function blockChildrenOf(
	block: Block,
	attrs: Record<string, unknown>,
	key: string,
	ctx: BlockRenderContext,
	depth: number,
): ReactNode {
	if (block.type === "codeBlock") return plainTextOf(block.content, "\n");
	if (block.type === "table") return renderTableSections(attrs, key, ctx);
	if (Array.isArray(block.content)) return renderInlines(block.content, key, inlineCtx(ctx, true));
	if (Array.isArray(block.children)) return renderBlocks(block.children, ctx, depth + 1, block.type === "checklist");
	return null;
}

function renderBlock(
	block: Block,
	key: string,
	ctx: BlockRenderContext,
	depth: number,
	inChecklist: boolean,
): ReactNode {
	if (block.type === "footnote" || BUILT_IN_MARK_TYPES.has(block.type)) return null;
	const Custom = componentOf(ctx.components, block.type);
	if (!Custom && !BUILT_IN_BLOCK_TYPES.has(block.type)) return null;
	const attrs = isRecord(block.attrs) ? block.attrs : {};
	const children =
		!Custom && BUILT_IN_VOID_BLOCKS.has(block.type) ? null : blockChildrenOf(block, attrs, key, ctx, depth);
	const media = resolveMedia(attrs, ctx.media);
	const headingId = ctx.headingIds.get(block);
	if (Custom) {
		const props: BlockRenderProps = {
			kind: "block",
			type: block.type,
			attrs,
			children,
			block,
			media,
			mediaList: resolveMediaList(attrs, ctx.media),
			headingId,
		};
		return <Custom key={key} {...props} />;
	}
	const builtIn = BUILT_IN_BLOCKS.get(block.type);
	return builtIn ? builtIn({ block, attrs, children, media, headingId, inChecklist, key }) : null;
}

/** 블록 목록을 중첩 깊이 상한(`32`) 안에서 재귀 렌더링한다. */
export function renderBlocks(
	blocks: readonly Block[],
	ctx: BlockRenderContext,
	depth: number,
	inChecklist: boolean,
): ReactNode[] {
	if (depth > MAX_DEPTH) return [];
	const out: ReactNode[] = [];
	blocks.forEach((block, index) => {
		if (!isRecord(block)) return;
		const key = `${depth}-${index}-${typeof block.id === "string" ? block.id : index}`;
		const rendered = renderBlock(block, key, ctx, depth, inChecklist);
		if (rendered !== null) out.push(rendered);
	});
	return out;
}

function renderFootnoteItem(entry: FootnoteEntry, ctx: BlockRenderContext): ReactNode {
	const Custom = componentOf(ctx.components, "footnote");
	const inlines = renderInlines(entry.block.content, `fn-${entry.number}`, inlineCtx(ctx, false));
	const attrs = isRecord(entry.block.attrs) ? entry.block.attrs : {};
	const body = Custom ? (
		<Custom
			kind="block"
			type="footnote"
			attrs={attrs}
			block={entry.block}
			media={resolveMedia(attrs, ctx.media)}
			mediaList={resolveMediaList(attrs, ctx.media)}
		>
			{inlines}
		</Custom>
	) : (
		inlines
	);
	return (
		<li key={entry.fnId} id={entry.fnId}>
			{body}
			<a href={`#${entry.firstRefId}`} aria-label={ctx.footnoteBackLabel}>
				↩
			</a>
		</li>
	);
}

/** 본문에서 참조된 각주 목록을 문서 하단 `<section data-monti-footnotes="">`로 렌더링한다. */
export function renderFootnotesSection(ctx: BlockRenderContext): ReactNode {
	if (ctx.footnotes.entries.length === 0) return null;
	return (
		<section data-monti-footnotes="">
			<ol>{ctx.footnotes.entries.map((entry) => renderFootnoteItem(entry, ctx))}</ol>
		</section>
	);
}
