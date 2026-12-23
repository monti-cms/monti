import type { Folder } from "../../../data/types.ts";
import { FolderDialog, MoveFolderDialog } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { FolderTrashConfirm } from "../../../entities/folder/ui/folder-trash-confirm.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type TrashConfirmState, UnpublishConfirmDialog } from "./list-dialogs.tsx";
import type { ListActions } from "./use-list-actions.ts";

/** 휴지통 확인창의 문구. 폴더와 발행된 글을 함께 보내면 두 결과를 모두 알린다. */
function useTrashCopy(state: TrashConfirmState | null) {
	const { list } = useMessages();
	const copy = usePublishCopy();
	if (state?.kind === "folder") return { title: list.trashFolderTitle, description: list.trashFolderNote };
	if (state?.kind === "mixed") {
		return {
			title: list.bulk.trashTitle(state.ids.length),
			description: state.hasPublished ? `${list.trashFolderNote} ${copy.trashPublishedNote}` : list.trashFolderNote,
		};
	}
	return { title: copy.trashPublishedTitle, description: copy.trashPublishedNote };
}

/** 목록 화면의 대화상자들: 폴더 만들기·이름 바꾸기, 이동, 휴지통 확인, 발행 취소 확인. */
export function ListPageDialogs({ actions, folders }: { actions: ListActions; folders: readonly Folder[] }) {
	const { moving } = actions;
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
				folders={folders}
				request={moving}
				pending={actions.pending}
				onClose={actions.closeMoveDialog}
				onSelect={(folderId) => {
					if (moving) void actions.move(moving, folderId);
				}}
			/>
			<FolderTrashConfirm
				open={actions.trashConfirm !== null}
				{...useTrashCopy(actions.trashConfirm)}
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
