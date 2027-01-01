import type { Block } from "@monti-cms/core";
import type { InboxLink } from "../../types.ts";

// 링크 조각은 주소를 본문에도 링크로 담는다. 같은 주소를 두 번 보이거나 넣지 않도록 가려내는 계산.

/** 서버가 발췌(`excerpt`)에 담는 최대 글자 수. 이보다 긴 주소는 발췌에서 잘려 있다. */
const EXCERPT_LENGTH = 200;

/** 본문 어딘가(자식 블록 · 표 칸 포함)에 `href`로 가는 링크가 있는지. */
export function hasLinkTo(blocks: readonly Block[], href: string): boolean {
	return blocks.some(({ content, attrs, children = [] }) => {
		const marks = [content, attrs?.rows].flat(4).flatMap((inline) => Object(inline).marks ?? []);
		return marks.some((mark) => mark?.type === "link" && mark.href === href) || hasLinkTo(children, href);
	});
}

interface Excerpted {
	link: InboxLink | null;
	excerpt: string | null;
}

/** 발췌에서 조각의 링크 주소를 뺀 메모. 주소뿐이면 `null`이다. */
export function memoOf({ link, excerpt }: Excerpted): string | null {
	if (!link || !excerpt) return excerpt;
	const words = excerpt.split(/\s+/);
	const cutAt = Array.from(excerpt).length >= EXCERPT_LENGTH ? words.length - 1 : -1;
	const memo = words.filter((word, at) => word !== link.url && !(at === cutAt && link.url.startsWith(word)));
	return memo.length === words.length ? excerpt : memo.join(" ") || null;
}

/** 링크 하나만 담은 조각인지: 직접 적은 제목 · 메모도, 그림도 없다. */
export const isLinkOnly = (item: Excerpted & { title: string | null; preview_media_id: string | null }): boolean =>
	item.link !== null && !item.title && !item.preview_media_id && memoOf(item) === null;
