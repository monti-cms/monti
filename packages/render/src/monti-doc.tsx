import type { ReactNode } from "react";
import { type BlockRenderContext, renderBlocks, renderFootnotesSection } from "./blocks";
import { collectFootnotes } from "./footnotes";
import { collectHeadings } from "./heading";
import { isSafeUrl } from "./safe-url";
import type { MontiDocProps, RenderMedia } from "./types";

const DEFAULT_FOOTNOTE_BACK_LABEL = "본문으로 돌아가기";

function addSafeMedia(map: Map<string, RenderMedia>, key: string, item: RenderMedia): void {
	if (isSafeUrl(item.url)) map.set(key.toLowerCase(), item);
}

function isMapLike(value: unknown): value is ReadonlyMap<string, RenderMedia> {
	if (value instanceof Map) return true;
	return (
		Object.prototype.toString.call(value) === "[object Map]" &&
		typeof (value as { [Symbol.iterator]?: unknown })[Symbol.iterator] === "function"
	);
}

function normalizeMedia(media: MontiDocProps["media"]): Map<string, RenderMedia> {
	const map = new Map<string, RenderMedia>();
	if (!media) return map;
	if (Array.isArray(media)) {
		for (const item of media) addSafeMedia(map, item.id, item);
		return map;
	}
	if (isMapLike(media)) {
		for (const [id, item] of media) addSafeMedia(map, id, item);
		return map;
	}
	for (const key of Object.keys(media)) {
		addSafeMedia(map, key, (media as Readonly<Record<string, RenderMedia>>)[key]);
	}
	return map;
}

/** Monti `Doc` JSON을 순수 시맨틱 HTML 기반 React 요소로 렌더링한다. */
export function MontiDoc({
	doc,
	media,
	components,
	idPrefix = "",
	footnoteBackLabel = DEFAULT_FOOTNOTE_BACK_LABEL,
}: MontiDocProps): ReactNode {
	const headings = collectHeadings(doc.blocks, idPrefix);
	const footnotes = collectFootnotes(doc.blocks, headings.usedIds, components, idPrefix);
	const ctx: BlockRenderContext = {
		media: normalizeMedia(media),
		components,
		headingIds: headings.idsByBlock,
		footnotes,
		footnoteBackLabel,
	};
	return (
		<>
			{renderBlocks(doc.blocks, ctx, 1, false)}
			{renderFootnotesSection(ctx)}
		</>
	);
}
