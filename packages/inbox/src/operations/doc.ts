import type { Block, Doc } from "@monti-cms/core";
import type { InboxItem, InboxItemSummary, InboxLink, StoredItem } from "../types";

/** 발췌에 담는 최대 글자 수. */
const EXCERPT_LENGTH = 200;

/** 블록과 그 아래의 모든 블록을 읽는 순서대로 펼친다. */
export function flatten(blocks: readonly Block[]): Block[] {
	return blocks.flatMap((block) => [block, ...flatten(block.children ?? [])]);
}

/** 본문 어딘가(표 칸 포함)에 `href`로 가는 링크 마크가 있는지. */
export function hasLinkTo(blocks: readonly Block[], href: string): boolean {
	const inlines = flatten(blocks).flatMap(({ content, attrs }) => [content, attrs?.rows].flat(4));
	const marks = inlines.flatMap((inline) => Object(inline).marks ?? []);
	return marks.some((mark) => mark?.type === "link" && mark.href === href);
}

/** 블록이 직접 담은 글자. 줄바꿈은 빈칸 하나로 바꾼다. */
function textOf(block: Block): string {
	return (block.content ?? [])
		.map((node) => {
			if (node.type === "text") return node.text;
			return node.type === "hardBreak" ? " " : "";
		})
		.join("");
}

/** 글에서 조각의 링크 주소를 뺀다. 주소가 따로 적혀 있지 않으면 글을 그대로 돌려준다. */
function withoutUrl(text: string, url: string | null): string {
	const words = text.split(/\s+/);
	return url !== null && words.includes(url) ? words.filter((word) => word !== url).join(" ") : text;
}

/**
 * 블록들의 글자를 빈칸으로 이어 붙인 본문 텍스트의 앞부분. 글자가 없으면 `null`. 링크 주소는 `link`에 이미 있으므로 자르기 전에 빼,
 * 긴 주소가 그 뒤의 메모를 밀어내지 않게 한다.
 */
function excerptOf(blocks: Block[], url: string | null): string | null {
	const text = withoutUrl(blocks.map(textOf).filter(Boolean).join(" "), url);
	return Array.from(text).slice(0, EXCERPT_LENGTH).join("") || null;
}

/** `attrs.mediaId`를 가진 첫 `image` 블록의 미디어 ID. 주소(`src`)만 있는 외부 이미지는 건너뛴다. */
function previewOf(blocks: Block[]): string | null {
	const ids = blocks.filter((block) => block.type === "image").map((block) => block.attrs?.mediaId);
	const first = ids.find((id) => typeof id === "string");
	return first?.toLowerCase() ?? null;
}

function linkOf(row: StoredItem): InboxLink | null {
	if (row.link_url === null) return null;
	return {
		url: row.link_url,
		title: row.link_title,
		description: row.link_description,
		image: row.link_image,
		site_name: row.link_site_name,
	};
}

/** 본문 전체 대신 발췌와 대표 이미지만 담은 요약. */
export function summaryOf(row: StoredItem): InboxItemSummary {
	const blocks = flatten(row.body?.blocks ?? []);
	return {
		id: row.id,
		title: row.title,
		link: linkOf(row),
		excerpt: excerptOf(blocks, row.link_url),
		preview_media_id: previewOf(blocks),
		has_body: row.body !== null,
		tags: row.tags,
		status: row.status,
		pinned_at: row.pinned_at,
		entries: row.entries,
		created_at: row.created_at,
		updated_at: row.updated_at,
	};
}

/** 본문까지 담은 상세. 본문이 없으면 `body` 키를 생략한다. */
export function itemOf(row: StoredItem): InboxItem {
	const summary = summaryOf(row);
	return row.body === null ? summary : { ...summary, body: row.body satisfies Doc };
}
