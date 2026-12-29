import { ConfirmDialog } from "@monti-cms/ui";
import { useState } from "react";
import type { Schema } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { CollectionsScreen, NavigateCollections } from "../../model/collections-location.ts";
import {
	type Collections,
	fieldAt,
	moveField,
	moveSubfield,
	removeCollection,
	removeField,
} from "../../model/schema-edit.ts";
import type { OwnWrite } from "../../model/schema-merge.ts";
import { useSchemaWrite } from "../use-schema-write.ts";
import type { FieldActions } from "./field-outline.tsx";
import type { CollectionsEditing } from "./use-schema-editor.ts";

/** 지울 것과, 확인 창을 열 때 보던 컬렉션 맵. */
interface Removal {
	collections: Collections;
	collection: string;
	/** 없으면 컬렉션을 지운다. */
	field?: string;
	name: string;
}

/** `path`의 필드를 제 묶음(최상위나 분기 하나) 안에서 `delta`칸 옮긴다. */
function movePath(collections: Collections, collection: string, path: string, delta: number): Collections {
	const [field = "", branch, subfield] = path.split(".");
	if (branch === undefined || subfield === undefined) return moveField(collections, { collection, field }, delta);
	return moveSubfield(collections, { collection, field, branch, subfield }, delta);
}

/** 패널에 열린 필드나 새 필드의 자리가 지워진 필드 자신이거나 그 안인지. */
function isInside(screen: CollectionsScreen, field: string): boolean {
	if (screen.kind !== "fields" || screen.panel === undefined) return false;
	const open = "field" in screen.panel ? screen.panel.field : screen.panel.createIn.branch;
	return open === field || open?.startsWith(`${field}.`) === true;
}

/** 컬렉션 탭의 쓰기를 한곳에 모은다: 폼에 넘길 저장 도구, 줄 옮기기, 지우기와 그 확인 창. */
export function useCollectionsEditing({
	collections,
	screen,
	onNavigate,
	onNotify,
	onDirtyChange,
	onSavingChange,
}: {
	collections: Collections;
	screen: CollectionsScreen;
	onNavigate: NavigateCollections;
	onNotify: (message: string) => void;
	onDirtyChange: (dirty: boolean) => void;
	onSavingChange: (saving: boolean) => void;
}) {
	const m = useMessages();
	const t = m.settings.collections;
	const { pending, write } = useSchemaWrite(onNotify);
	const [message, setMessage] = useState<string | null>(null);
	const [ownWrite, setOwnWrite] = useState<OwnWrite | null>(null);
	const [removal, setRemoval] = useState<Removal | null>(null);

	const commit = (from: Collections, next: Collections, onSaved?: (updated: Schema) => void) =>
		void write({ collections: next, expected: { collections: from } }, { onSaved, onError: setMessage });

	const actions: FieldActions = {
		pending,
		onMove: (path, delta) => {
			if (pending || screen.kind !== "fields") return;
			const next = movePath(collections, screen.collection, path, delta);
			if (next === collections) return;
			commit(collections, next, (updated) => setOwnWrite({ from: collections, to: updated.collections }));
		},
		onRemove: (path) => {
			if (pending || screen.kind !== "fields") return;
			const place = { collection: screen.collection, path };
			const name = fieldAt(collections, place)?.label || (path.split(".").at(-1) ?? path);
			setRemoval({ collections, collection: screen.collection, field: path, name });
		},
	};

	const remove = ({ collections: from, collection, field }: Removal) => {
		if (field !== undefined) {
			commit(from, removeField(from, { collection, path: field }), () => {
				if (isInside(screen, field)) onNavigate({ collection, view: "fields" }, { replace: true, force: true });
			});
			return;
		}
		commit(from, removeCollection(from, collection), (updated) =>
			onNavigate({ collection: Object.keys(updated.collections)[0] }, { replace: true, force: true }),
		);
	};

	const editing: CollectionsEditing = {
		collections,
		pending,
		write,
		onDirtyChange,
		onSavingChange,
		ownWrite,
		onLateError: setMessage,
	};
	const copy = removal?.field === undefined ? t.confirm.collection : t.confirm.field;
	return {
		editing,
		actions,
		message,
		askRemoveCollection: (collection: string) =>
			setRemoval({ collections, collection, name: collections[collection]?.label || collection }),
		dialog: (
			<ConfirmDialog
				open={removal !== null}
				onOpenChange={(open) => {
					if (!open) setRemoval(null);
				}}
				title={removal ? copy.title(removal.name) : ""}
				description={copy.note}
				confirmLabel={t.remove}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					setRemoval(null);
					if (removal) remove(removal);
				}}
			/>
		),
	};
}
