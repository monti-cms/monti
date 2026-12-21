import type { Folder } from "../../../data/types.ts";
import { descendantFolderIds } from "../../../entities/folder/model/tree.ts";
import { FolderDialog, MoveFolderDialog } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { FolderTrashConfirm } from "../../../entities/folder/ui/folder-trash-confirm.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { UnpublishConfirmDialog } from "./list-dialogs.tsx";
import type { ListActions } from "./use-list-actions.ts";

/** 목록 화면의 대화상자들: 폴더 만들기·이름 바꾸기, 이동, 휴지통 확인, 발행 취소 확인. */
export function ListPageDialogs({ actions, folders }: { actions: ListActions; folders: readonly Folder[] }) {
	const m = useMessages();
	const copy = usePublishCopy();
	const isFolderTrash = actions.trashConfirm?.kind === "folder";
	return (
		<>
			<FolderDialog
				state={actions.folders.dialog}
				pending={actions.pending}
				serverError={actions.folders.error}
				onClose={actions.folders.closeDialog}
				onSubmit={actions.folders.submit}
				onClearError={actions.folders.clearError}
			/>
			<MoveFolderDialog
				open={actions.moveEntry !== null || actions.moveFolder !== null}
				folders={folders}
				currentFolderId={actions.moveFolder ? actions.moveFolder.parent_id : (actions.moveEntry?.folder_id ?? null)}
				disabledFolderIds={actions.moveFolder ? descendantFolderIds(folders, actions.moveFolder.id) : undefined}
				pending={actions.pending}
				onClose={actions.closeMoveDialog}
				onSelect={actions.moveSingleToFolder}
			/>
			<FolderTrashConfirm
				open={actions.trashConfirm !== null}
				title={isFolderTrash ? m.list.trashFolderTitle : copy.trashPublishedTitle}
				description={isFolderTrash ? m.list.trashFolderNote : copy.trashPublishedNote}
				onClose={actions.closeTrashConfirm}
				onConfirm={actions.confirmTrash}
			/>
			<UnpublishConfirmDialog
				state={actions.unpublishConfirm}
				onClose={actions.closeUnpublishConfirm}
				onConfirm={actions.confirmUnpublish}
			/>
		</>
	);
}
