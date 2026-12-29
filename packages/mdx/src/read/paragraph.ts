import { toString as plainText } from "mdast-util-to-string";
import { isSafeUrl, mediaIdOf } from "../addresses.ts";
import type { Inline } from "../marks.ts";
import type { KeptBlock } from "../types.ts";
import { isRecord } from "../values.ts";
import { FILE_TYPE, type ReadContext } from "./context.ts";
import type { Draft } from "./draft.ts";
import { type InlineResult, markUnread, readInlines, targetOf } from "./inline.ts";
import type { Item } from "./tags.ts";

export function paragraphDraft(content: Inline[]): Draft {
	return { type: "paragraph", content };
}

/** 미디어나 안전한 주소를 가리키는 속성. 채택할 수 없는 주소면 `undefined`다. */
function addressOf(url: string, key: "src" | "url"): Record<string, string> | undefined {
	const mediaId = mediaIdOf(url);
	if (mediaId !== undefined) return { mediaId };
	return isSafeUrl(url) ? { [key]: url } : undefined;
}

/** 주소를 채택할 수 없는 이미지나 파일이 남기는 이름. */
function readName(name: unknown): Draft[] {
	return typeof name === "string" && name.trim() ? [paragraphDraft([{ type: "text", text: name }])] : [];
}

/** 외부 파일이나 미디어 파일. 주소를 채택할 수 없으면 이름만 글로 남긴다. */
export function readFile(url: string, label: string | undefined): Draft[] {
	const address = addressOf(url, "url");
	if (!address) return readName(label);
	return [{ type: FILE_TYPE, attrs: { ...address, ...(label === undefined ? {} : { label }) } }];
}

/** 표의 칸에 위험한 주소의 링크가 있는지. */
function hasUnsafeLink(value: unknown): boolean {
	if (typeof value !== "object" || value === null) return false;
	if (isRecord(value) && value.type === "link" && value.href !== undefined) {
		if (typeof value.href !== "string" || !isSafeUrl(value.href)) return true;
	}
	return Object.values(value).some(hasUnsafeLink);
}

/** 이름과 주소를 담는 내장 블록의 속성. */
const ADDRESSED = new Map([
	["image", { key: "src", name: "alt" } as const],
	[FILE_TYPE, { key: "url", name: "label" } as const],
]);

/**
 * 등록한 정의로 읽은 블록. 정의의 `type`이 내장 블록과 같으면 내장 블록처럼 안전한 주소만 채택한다. 읽을 수 없으면
 * `undefined`다.
 */
export function readDefined(draft: Draft): Draft[] | undefined {
	const { type, attrs = {} } = draft;
	if (type === "table") return hasUnsafeLink(attrs.rows) ? undefined : [draft];
	const addressed = ADDRESSED.get(type);
	if (!addressed || attrs[addressed.key] === undefined) return [draft];
	const { [addressed.key]: url, ...rest } = attrs;
	if (typeof url !== "string") return undefined;
	const address = addressOf(url, addressed.key);
	return address ? [{ ...draft, attrs: { ...rest, ...address } }] : readName(rest[addressed.name]);
}

/** 문단 바로 아래의 이미지와 `media:` 링크는 문단 밖의 블록이 된다. */
function readEmbedded(context: ReadContext, item: Item): Draft[] | undefined {
	if (item.type === "image" || item.type === "imageReference") {
		const { url, title } = targetOf(context, item);
		const address = addressOf(url, "src");
		if (!address) return undefined;
		const attrs = { ...address, ...(item.alt ? { alt: item.alt } : {}), ...(title ? { caption: title } : {}) };
		return [{ type: "image", attrs }];
	}
	if (item.type !== "link" && item.type !== "linkReference") return undefined;
	const { url } = targetOf(context, item);
	return mediaIdOf(url) === undefined ? undefined : readFile(url, plainText(item) || undefined);
}

/** 다른 블록으로 나뉜 문단 조각에서 나뉜 자리의 빈칸을 뗀다. */
function trimEnds(content: readonly Inline[]): Inline[] {
	const trimmed = content.map((node, index) => {
		if (node.type !== "text") return node;
		const start = index === 0 ? node.text.trimStart() : node.text;
		return { ...node, text: index === content.length - 1 ? start.trimEnd() : start };
	});
	return trimmed.filter((node) => node.type !== "text" || node.text !== "");
}

/** 문단 하나를 읽는다. 안에 이미지나 파일이 있으면 그 앞뒤로 나눈다. */
export function splitParagraph(
	context: ReadContext,
	items: readonly Item[],
): { drafts: Draft[]; unread?: KeptBlock["kind"] } {
	const total: InlineResult = { content: [] };
	const drafts: Draft[] = [];
	const embedded = items.map((item) => readEmbedded(context, item));
	const isSplit = embedded.some(Boolean);
	let start = 0;
	for (let index = 0; index <= items.length; index += 1) {
		if (index < items.length && !embedded[index]) continue;
		const { content, unread } = readInlines(context, items.slice(start, index));
		markUnread(total, unread);
		const kept = isSplit ? trimEnds(content) : content;
		if (kept.length > 0) drafts.push(paragraphDraft(kept));
		drafts.push(...(embedded[index] ?? []));
		start = index + 1;
	}
	return { drafts, ...(total.unread ? { unread: total.unread } : {}) };
}
