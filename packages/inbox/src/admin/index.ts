import { type AdminPlugin, defineAdminPlugin } from "@monti-cms/admin";

export interface InboxAdminOptions {
	/** 인박스에서 업로드한 파일을 저장할 루트 미디어 폴더 이름(기본 `"inbox"`). */
	mediaFolder?: string;
}

/** `@monti-cms/inbox` 어드민 UI 플러그인 생성기. */
export function createInboxAdminPlugin(_options: InboxAdminOptions = {}): AdminPlugin {
	return defineAdminPlugin({ name: "inbox" });
}

export default createInboxAdminPlugin();
