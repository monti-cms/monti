import { ConfirmDialog } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export {
	FolderDialog,
	type FolderDialogState,
	MoveFolderDialog,
} from "../../../entities/folder/ui/folder-dialogs.tsx";

export interface TrashConfirmState {
	kind: "entry" | "entries" | "folder";
	ids: string[];
}

export interface TrashConfirmDialogProps {
	state: TrashConfirmState | null;
	onClose: () => void;
	onConfirm: () => void;
}

/** 발행본이 있는 글 또는 폴더를 휴지통으로 옮기기 전 확인 대화상자. */
export function TrashConfirmDialog({ state, onClose, onConfirm }: TrashConfirmDialogProps) {
	const m = useMessages();
	const isFolder = state?.kind === "folder";
	return (
		<ConfirmDialog
			open={state !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={isFolder ? m.list.trashFolderTitle : m.list.trashPublishedTitle}
			description={isFolder ? m.list.trashFolderNote : m.list.trashPublishedNote}
			confirmLabel={m.list.toTrash}
			cancelLabel={m.cancel}
			danger
			onConfirm={onConfirm}
		/>
	);
}

export interface UnpublishConfirmState {
	ids: string[];
	bulk: boolean;
	/** 창을 연 순간의 언어. 확인할 때 이 언어로 보낸다. */
	locale: string;
}

export interface UnpublishConfirmDialogProps {
	state: UnpublishConfirmState | null;
	pending?: boolean;
	onClose: () => void;
	onConfirm: () => void;
}

/** 단건·일괄 발행 취소 전 확인 대화상자. */
export function UnpublishConfirmDialog({ state, pending = false, onClose, onConfirm }: UnpublishConfirmDialogProps) {
	const m = useMessages();
	return (
		<ConfirmDialog
			open={state !== null}
			onOpenChange={(open) => {
				if (!open && !pending) onClose();
			}}
			title={m.editor.more.unpublishTitle}
			description={m.editor.more.unpublishNote}
			confirmLabel={m.editor.more.unpublish}
			cancelLabel={m.cancel}
			danger
			onConfirm={onConfirm}
		/>
	);
}
