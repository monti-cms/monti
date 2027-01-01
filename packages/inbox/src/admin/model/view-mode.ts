export type InboxViewMode = "list" | "masonry";

/** 브라우저에 적어 둔 보기 방식. 모르는 값이면 메이슨리다. */
export function parseInboxViewMode(stored: string | null): InboxViewMode {
	return stored === "list" ? "list" : "masonry";
}
