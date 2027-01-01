/** 관리자가 알려 주는 지금 화면(`AdminPluginContext`)에서 `자료`를 보일지 정하는 데 쓰는 부분. */
interface ScreenContext {
	screen: string;
	collection?: string;
	entryId?: string;
}

/** 아직 저장하지 않은 새 글의 `entryId`. */
export const NEW_ENTRY = "new";

/** 글을 쓰는 편집 화면인지. 아직 저장하지 않은 새 글도 저장된 글과 똑같이 자료를 쓴다. */
export function canShowEntryReferences({ screen, collection }: ScreenContext): boolean {
	return screen === "editor" && collection !== undefined;
}
