/** 관리자가 알려 주는 지금 화면(`AdminPluginContext`)에서 `자료`를 보일지 정하는 데 쓰는 부분. */
interface ScreenContext {
	screen: string;
	collection?: string;
	entryId?: string;
}

/** 연결할 글이 서버에 있는 화면, 곧 저장된 글의 편집 화면인지. */
export function canShowEntryReferences({ screen, collection, entryId }: ScreenContext): boolean {
	return screen === "editor" && Boolean(collection) && Boolean(entryId) && entryId !== "new";
}
