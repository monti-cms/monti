import type { InboxMessages } from "../messages.ts";
import { isSafeExternalUrl } from "../model/capture.ts";
import type { InboxListItem } from "./client.ts";

/** 조각을 부르는 이름: 제목, 없으면 링크 제목 · 본문 · 주소. */
export const nameOf = ({ title, link, excerpt, preview_media_id }: InboxListItem, m: InboxMessages): string =>
	title || link?.title || excerpt || link?.url || (preview_media_id ? m.image : m.untitled);

/** 링크의 사이트 이름. 없으면 주소의 도메인이다. */
export const siteOf = ({ url, site_name }: { url: string; site_name: string | null }): string =>
	site_name || (URL.canParse(url) ? new URL(url).hostname : url);

/** 열거나 그려도 되는 주소만 돌려준다. */
export const safeUrl = (url: string | null | undefined): string | undefined =>
	isSafeExternalUrl(url ?? null) ? (url ?? undefined) : undefined;

/** 조각을 바로 여는 관리자 안의 자리. */
export const itemPath = (id: string): string => `/p/inbox/inbox?item=${encodeURIComponent(id)}`;
