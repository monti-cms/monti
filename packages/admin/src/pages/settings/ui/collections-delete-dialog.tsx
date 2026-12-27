import { ConfirmDialog } from "@monti-cms/ui";
import type { Schema } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import {
	removeCollection,
	removeConditionalSubfield,
	removeField,
	upsertCollection,
} from "../model/schema-edit-model.ts";

export type DeleteConfirmState =
	| { kind: "collection"; key: string; label: string; baseCollections: Schema["collections"] }
	| { kind: "field"; collectionKey: string; fieldKey: string; label: string; baseCollections: Schema["collections"] }
	| {
			kind: "subfield";
			collectionKey: string;
			fieldKey: string;
			branch: string;
			subKey: string;
			label: string;
			baseCollections: Schema["collections"];
	  }
	| null;

interface CollectionsDeleteDialogProps {
	target: DeleteConfirmState;
	onClose: () => void;
	onCommit: (
		nextCollections: Schema["collections"],
		expectedCollections: Schema["collections"],
		selectKey?: string,
	) => void;
}

/** 컬렉션 · 필드 · 조건부 하위 필드 삭제 확인 대화창. 확인 시점에 사용자가 보던 기준 `baseCollections`로 저장을 요청한다. */
export function CollectionsDeleteDialog({ target, onClose, onCommit }: CollectionsDeleteDialogProps) {
	const m = useMessages();
	const c = m.settings.collections;

	const handleConfirm = () => {
		const current = target;
		onClose();
		if (!current) return;
		if (current.kind === "collection") {
			const next = removeCollection(current.baseCollections, current.key);
			onCommit(next, current.baseCollections, Object.keys(next)[0]);
			return;
		}
		const col = current.baseCollections[current.collectionKey];
		if (!col) return;
		const nextCol =
			current.kind === "field"
				? removeField(col, current.fieldKey)
				: removeConditionalSubfield(col, current.fieldKey, current.branch, current.subKey);
		onCommit(upsertCollection(current.baseCollections, current.collectionKey, nextCol), current.baseCollections);
	};

	const title =
		target?.kind === "collection"
			? c.confirmDeleteCollectionTitle(target.label)
			: target
				? c.confirmDeleteFieldTitle(target.label)
				: "";
	const description = target?.kind === "collection" ? c.confirmDeleteCollectionNote : c.confirmDeleteFieldNote;

	return (
		<ConfirmDialog
			open={target !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={title}
			description={description}
			confirmLabel={c.deleteCollection}
			cancelLabel={m.cancel}
			danger
			onConfirm={handleConfirm}
		/>
	);
}
