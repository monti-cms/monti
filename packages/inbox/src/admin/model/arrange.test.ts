import { expect, it } from "vitest";
import type { PromoteWarning } from "../../types.ts";
import { canShowEntryReferences } from "./context.ts";
import { findRootFolderByName } from "./folder.ts";
import { reorderPickedIds, togglePickedId } from "./pick.ts";
import { formatPromoteWarning } from "./warning.ts";

it("INB-ADM-26 선택 순번 · 순서 이동 · 루트 폴더 찾기 · 경고 문구 · 자료 표시 조건을 계산한다", () => {
	const ids = ["a", "b", "c"];
	// INB-ADM-26.1
	expect([togglePickedId(ids, "d"), togglePickedId(ids, "b"), togglePickedId([], "a")]).toEqual([
		["a", "b", "c", "d"],
		["a", "c"],
		["a"],
	]);
	// INB-ADM-26.1
	expect([reorderPickedIds(ids, 1, 0), reorderPickedIds(ids, 0, 2), reorderPickedIds(ids, 2, 0)]).toEqual([
		["b", "a", "c"],
		["b", "c", "a"],
		["c", "a", "b"],
	]);
	const refused = [
		[1, 1],
		[0, 3],
		[3, 0],
		[-1, 0],
		[0, -1],
	] as const;
	// INB-ADM-26.1
	expect(refused.map(([from, to]) => reorderPickedIds(ids, from, to) === ids)).toEqual(refused.map(() => true));

	const folder = (id: string, name: string, parent_id: string | null) => ({ id, name, parent_id });
	const loose = folder("loose", "Inbox", null);
	const exact = folder("exact", "inbox", null);
	const nested = folder("nested", "inbox", "loose");
	// INB-ADM-26.2
	expect([
		findRootFolderByName([nested, loose, exact], "inbox"),
		findRootFolderByName([nested, loose], "inbox"),
		findRootFolderByName([nested, folder("other", "자료", null)], "inbox"),
	]).toEqual([exact, loose, undefined]);

	const warnings: PromoteWarning[] = [
		{ kind: "dropped_body" },
		{ kind: "dropped_reference", item_id: "a", path: "body", refId: "m1" },
		{ kind: "incompatible_body", item_id: "a", issues: [] },
	];
	// INB-ADM-26.3
	expect(warnings.map((warning) => formatPromoteWarning(warning, "ko"))).toEqual([
		"본문이 없는 컬렉션이라 본문을 뺐어요",
		"휴지통에 있는 파일을 뺐어요",
		"본문 형식이 맞지 않아 뺐어요",
	]);
	// INB-ADM-26.3
	expect(warnings.map((warning) => formatPromoteWarning(warning, "en"))).toEqual([
		"Body left out: this collection has none",
		"A file in the trash was left out",
		"Body left out: unsupported format",
	]);
	const saved = { screen: "editor", collection: "posts", entryId: "e1" } as const;
	// INB-ADM-26.3
	expect([
		canShowEntryReferences(saved),
		canShowEntryReferences({ ...saved, entryId: "new" }),
		canShowEntryReferences({ ...saved, entryId: undefined }),
		canShowEntryReferences({ ...saved, collection: undefined }),
		canShowEntryReferences({ ...saved, screen: "list" }),
	]).toEqual([true, false, false, false, false]);
});
