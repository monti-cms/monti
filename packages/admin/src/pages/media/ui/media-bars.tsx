import { BulkActionBar, Button, Divider, Icon } from "@monti-cms/ui";
import { Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { BulkMoveFolderMenu } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { MediaPager, type MediaPagerProps } from "../../../entities/media/ui/media-pager.tsx";
import {
	StatusBarStart,
	useStatusBarContext,
	useStatusBarSidePanel,
} from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 앱 공통 상태 줄에 미디어 화면임을 알리고, 왼쪽에 쪽 이동을 꽂는다. 파일을 읽는 동안에는 쪽 이동이 없다. */
export function MediaStatusBar({ pager, sidePanelOpen = false }: { pager?: MediaPagerProps; sidePanelOpen?: boolean }) {
	useStatusBarContext({ screen: "media" });
	useStatusBarSidePanel(sidePanelOpen);
	return <StatusBarStart>{pager ? <MediaPager {...pager} /> : null}</StatusBarStart>;
}

export interface MediaBulkBarProps {
	count: number;
	pending: boolean;
	folders: readonly Folder[];
	selectedIds: readonly string[];
	onClear: () => void;
	onBulkMove: (ids: readonly string[], folderId: string | null) => void;
	onBulkTrash: (ids: readonly string[]) => void;
}

/** 미디어 다중 선택 하단 일괄 작업 막대. */
export function MediaBulkBar({
	count,
	pending,
	folders,
	selectedIds,
	onClear,
	onBulkMove,
	onBulkTrash,
}: MediaBulkBarProps) {
	const m = useMessages();
	return (
		<BulkActionBar
			count={count}
			label={m.list.bulk.toolbarLabel}
			selectedLabel={m.media.bulkSelectedCount(count)}
			clearLabel={m.list.bulk.clear}
			onClear={onClear}
		>
			<BulkMoveFolderMenu
				folders={folders}
				pending={pending}
				onSelect={(folderId) => onBulkMove(selectedIds, folderId)}
			/>
			<Divider orientation="vertical" />
			<Button variant="danger" size="md" disabled={pending} onClick={() => onBulkTrash(selectedIds)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.bulk.toTrash}
			</Button>
		</BulkActionBar>
	);
}
