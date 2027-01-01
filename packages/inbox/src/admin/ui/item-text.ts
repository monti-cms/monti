import type { InboxMessages } from "../messages.ts";
import { isSafeExternalUrl } from "../model/capture.ts";
import type { InboxListItem } from "./client.ts";

/** 글·그림·링크 없이 파일 같은 본문 블록만 든 조각인지. */
export const isFileLike = ({ title, link, excerpt, preview_media_id, has_body }: InboxListItem): boolean =>
	has_body && !title && !link && !excerpt && !preview_media_id;

/** 직접 적은 제목 · 링크 · 발췌가 없어 대체 이름을 쓰는 조각인지. */
export const isFallbackName = ({ title, link, excerpt }: InboxListItem): boolean =>
	!(title || link?.title || excerpt || link?.url);

/** 조각을 부르는 이름: 제목, 없으면 링크 제목 · 본문 · 주소, 그마저 없으면 이미지 · 파일 · 제목 없음. */
export const nameOf = (item: InboxListItem, m: InboxMessages): string =>
	item.title ||
	item.link?.title ||
	item.excerpt ||
	item.link?.url ||
	(item.preview_media_id ? m.image : isFileLike(item) ? m.file : m.untitled);

/** 링크의 사이트 이름. 없으면 주소의 도메인이다. */
export const siteOf = ({ url, site_name }: { url: string; site_name: string | null }): string =>
	site_name || (URL.canParse(url) ? new URL(url).hostname : url);

/** 열거나 그려도 되는 주소만 돌려준다. */
export const safeUrl = (url: string | null | undefined): string | undefined =>
	isSafeExternalUrl(url ?? null) ? (url ?? undefined) : undefined;

/** 조각을 바로 여는 관리자 안의 자리. */
export const itemPath = (id: string): string => `/p/inbox/inbox?item=${encodeURIComponent(id)}`;
