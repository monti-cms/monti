import type { AdminPluginContext } from "@monti-cms/admin";
import { expect, test } from "vitest";
import { canShowRevisions, hasUnpublishedDraft, nextRevisionOffset } from "./guard.ts";

test("REV-ADM-15 저장된 글의 편집 화면에서만 이력 단추를 보여 준다", () => {
	const saved: AdminPluginContext = { screen: "editor", collection: "posts", entryId: "e1", locale: "ko" };
	const hidden: AdminPluginContext[] = [
		{ ...saved, entryId: "new" },
		{ ...saved, entryId: "" },
		{ ...saved, entryId: undefined },
		{ ...saved, locale: undefined },
		{ ...saved, screen: "list" },
		{ ...saved, screen: "media" },
		{ ...saved, screen: "other" },
	];
	// REV-ADM-15.1
	expect(canShowRevisions(saved)).toBe(true);
	// REV-ADM-15.2
	expect(hidden.map(canShowRevisions)).toEqual(hidden.map(() => false));
});

test("REV-ADM-18 남은 이력이 있을 때만 다음 묶음 오프셋을 계산한다", () => {
	// REV-ADM-18.1
	expect([nextRevisionOffset(20, 25), nextRevisionOffset(25, 25), nextRevisionOffset(0, 0)]).toEqual([
		20,
		undefined,
		undefined,
	]);
});

test("REV-ADM-24 미저장 변경이나 발행되지 않은 작업본이 있으면 덮어쓰기 대상으로 판정한다", () => {
	// REV-ADM-24.1
	expect([
		hasUnpublishedDraft(false, "published"),
		hasUnpublishedDraft(true, "published"),
		hasUnpublishedDraft(false, "changed"),
		hasUnpublishedDraft(false, "draft"),
	]).toEqual([false, true, true, true]);
});
