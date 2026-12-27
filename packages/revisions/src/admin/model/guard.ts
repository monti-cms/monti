import type { AdminPluginContext } from "@monti-cms/admin";

// 이력 화면을 여는 조건과 목록 · 복원의 예/아니오 판단.

/** 아직 저장하지 않은 새 글의 `entryId`. */
const NEW_ENTRY = "new";

/** 저장된 글의 편집 화면에서만 이력을 보여 준다. */
export function canShowRevisions({ screen, entryId, locale }: AdminPluginContext): boolean {
	return screen === "editor" && Boolean(entryId) && entryId !== NEW_ENTRY && Boolean(locale);
}

/** 다음 묶음의 오프셋. 다 불러왔으면 `undefined`다. */
export function nextRevisionOffset(loaded: number, total: number): number | undefined {
	return loaded < total ? loaded : undefined;
}

/** 복원하면 사라지는 작업본이 있는지: 저장하지 않은 변경이나, 저장했지만 발행하지 않은 내용. */
export function hasUnpublishedDraft(isDirty: boolean, status: string | undefined): boolean {
	return isDirty || status !== "published";
}
