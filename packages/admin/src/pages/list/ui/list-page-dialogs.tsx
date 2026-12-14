import type { Folder } from "../../../data/types.ts";
import { descendantFolderIds } from "../model/rows.ts";
import { FolderDialog, MoveFolderDialog, TrashConfirmDialog, UnpublishConfirmDialog } from "./list-dialogs.tsx";
import type { ListActions } from "./use-list-actions.ts";

/** 목록 화면의 대화상자들: 폴더 만들기·이름 바꾸기, 이동, 휴지통 확인, 발행 취소 확인. */
export function ListPageDialogs({ actions, folders }: { actions: ListActions; folders: readonly Folder[] }) {
	return (
		<>
			<FolderDialog
				state={actions.folderDialog}
				pending={actions.pending}
				serverError={actions.folderError}
				onClose={actions.closeFolderDialog}
				onSubmit={actions.submitFolder}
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
			<TrashConfirmDialog
				state={actions.trashConfirm}
				onClose={actions.closeTrashConfirm}
				onConfirm={actions.confirmTrash}
			/>
			<UnpublishConfirmDialog
				state={actions.unpublishConfirm}
				pending={actions.pending}
				onClose={actions.closeUnpublishConfirm}
				onConfirm={actions.confirmUnpublish}
			/>
		</>
	);
}
