import type { LeaveCheck } from "../../../../shared/lib/leave-guard.ts";
import type { CollectionsScreen, NavigateCollections } from "../../model/collections-location.ts";
import { type Collections, moveField, moveSubfield } from "../../model/schema-edit.ts";
import { dropCollection, dropField } from "../../model/settings-draft.ts";
import type { SettingsWork } from "../use-settings-work.ts";
import type { FieldActions } from "./field-outline.tsx";

/** `path`의 필드를 제 묶음(최상위나 분기 하나) 안에서 `delta`칸 옮긴다. */
function movePath(collections: Collections, collection: string, path: string, delta: number): Collections {
	const [field = "", branch, subfield] = path.split(".");
	if (branch === undefined || subfield === undefined) return moveField(collections, { collection, field }, delta);
	return moveSubfield(collections, { collection, field, branch, subfield }, delta);
}

/** 패널에 열린 필드나 새 필드의 자리가 지워진 필드 자신이거나 그 안인지. */
function isInside(screen: CollectionsScreen, field: string): boolean {
	if (screen.kind !== "fields" || screen.panel === undefined) return false;
	if ("preview" in screen.panel) return false;
	const open = "field" in screen.panel ? screen.panel.field : screen.panel.createIn.branch;
	return open === field || open?.startsWith(`${field}.`) === true;
}

/** 폼 밖에서 초안을 고치는 일: 줄 옮기기와 지우기. 열려 있던 것을 지우면 남은 것으로 옮긴다. */
export function useCollectionActions({
	work: { collections, pending, editCollections },
	screen,
	onNavigate,
	confirmLeave,
}: {
	work: SettingsWork;
	screen: CollectionsScreen;
	onNavigate: NavigateCollections;
	confirmLeave: LeaveCheck["confirmLeave"];
}): { field: FieldActions; removeCollection: (collection: string) => void } {
	return {
		field: {
			pending,
			onMove: (path, delta) => {
				if (pending || screen.kind !== "fields") return;
				editCollections((edit) => ({ ...edit, mine: movePath(edit.mine, screen.collection, path, delta) }));
			},
			onRemove: async (path) => {
				if (pending || screen.kind !== "fields") return;
				const { collection } = screen;
				// 지우면 닫힐 패널에 적던 새 필드가 있으면, 지우기 전에 버려도 되는지 묻는다.
				if (isInside(screen, path) && !(await confirmLeave("within"))) return;
				editCollections((edit) => dropField(edit, { collection, path }));
				if (isInside(screen, path)) onNavigate({ collection, view: "fields" }, { replace: true, force: true });
			},
		},
		removeCollection: (collection) => {
			editCollections((edit) => dropCollection(edit, collection));
			const [next] = Object.keys(collections).filter((key) => key !== collection);
			onNavigate({ collection: next }, { replace: true, force: true });
		},
	};
}
