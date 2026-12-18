import { ConfirmDialog } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface FolderTrashConfirmProps {
	open: boolean;
	/** 화면마다 다른 문구(폴더 · 발행된 글 · 쓰는 곳이 있는 파일). */
	title: string;
	description: string;
	onClose: () => void;
	onConfirm: () => void;
}

/** 폴더 · 항목을 휴지통으로 옮기기 전 확인창(글 목록 · 미디어 공용). 확인은 잠금을 얻은 뒤에 창을 닫는다. */
export function FolderTrashConfirm({ open, title, description, onClose, onConfirm }: FolderTrashConfirmProps) {
	const m = useMessages();
	return (
		<ConfirmDialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={title}
			description={description}
			confirmLabel={m.list.toTrash}
			cancelLabel={m.cancel}
			danger
			onConfirm={onConfirm}
		/>
	);
}
