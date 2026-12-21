import { BulkActionBar, Button, Divider, Icon, LocaleMenu, Pager } from "@monti-cms/ui";
import { Trash2 } from "lucide-react";
import type { Folder } from "../../../data/types.ts";
import { BulkMoveFolderMenu } from "../../../entities/folder/ui/folder-dialogs.tsx";
import {
	StatusBarStart,
	useStatusBarContext,
	useStatusBarSidePanel,
} from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

const PAGE_SIZES = [25, 50, 100] as const;

interface ListPagerProps {
	page: number;
	totalPages: number;
	pageSize: 25 | 50 | 100;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange: (nextSize: 25 | 50 | 100) => void;
}

/** 상태 줄 왼쪽의 목록 쪽 이동과 쪽당 글 수. */
function ListPager({ page, totalPages, pageSize, onPageChange, onPageSizeChange }: ListPagerProps) {
	const m = useMessages();
	return (
		<Pager
			page={page}
			totalPages={totalPages}
			previousLabel={m.list.previous}
			nextLabel={m.list.next}
			onPageChange={onPageChange}
			pageSize={pageSize}
			pageSizes={PAGE_SIZES}
			pageSizeLabel={m.list.pageSize}
			formatPageSize={m.list.perPage}
			onPageSizeChange={onPageSizeChange}
		/>
	);
}

export interface ListStatusBarProps {
	collection: string;
	/** 사이트 언어. 둘 이상일 때만 언어 메뉴가 선다. */
	locales: readonly string[];
	/** 목록이 보는 언어. */
	locale: string;
	onSelectLocale: (locale: string) => void;
	/** 오른쪽 상세 패널이 열려 있는지. */
	sidePanelOpen?: boolean;
	/** 쪽 정보. 목록을 읽는 동안에는 없다. */
	pager?: ListPagerProps;
}

/** 앱 공통 상태 줄에 목록의 맥락을 알리고, 왼쪽에 언어 메뉴 · 세로 구분선 · 쪽 이동을 꽂는다. */
export function ListStatusBar({
	collection,
	locales,
	locale,
	onSelectLocale,
	sidePanelOpen = false,
	pager,
}: ListStatusBarProps) {
	const m = useMessages();
	useStatusBarContext({ screen: "list", collection, locale });
	useStatusBarSidePanel(sidePanelOpen);
	const multilingual = locales.length > 1;
	return (
		<StatusBarStart>
			{multilingual ? (
				<LocaleMenu
					scope="site"
					locales={locales.map((code) => ({ code, name: localeName(code, code) }))}
					value={locale}
					onValueChange={onSelectLocale}
					labels={m.editor.translation.menu}
				/>
			) : null}
			{multilingual && pager ? <Divider orientation="vertical" /> : null}
			{pager ? <ListPager {...pager} /> : null}
		</StatusBarStart>
	);
}

export interface ListBulkBarProps {
	count: number;
	pending: boolean;
	folders: readonly Folder[];
	allIds: string[];
	publishIds: string[];
	unpublishIds: string[];
	hasPublished: boolean;
	onClear: () => void;
	onBulkMove: (ids: string[], folderId: string | null) => void;
	onBulkPublish: (ids: string[]) => void;
	onBulkUnpublish: (ids: string[]) => void;
	onBulkTrash: (ids: string[], hasPublished: boolean) => void;
}

/** 하단 중앙 플로팅 일괄 작업 막대. */
export function ListBulkBar({
	count,
	pending,
	folders,
	allIds,
	publishIds,
	unpublishIds,
	hasPublished,
	onClear,
	onBulkMove,
	onBulkPublish,
	onBulkUnpublish,
	onBulkTrash,
}: ListBulkBarProps) {
	const m = useMessages();
	const copy = usePublishCopy();
	return (
		<BulkActionBar
			count={count}
			label={m.list.bulk.toolbarLabel}
			selectedLabel={m.list.bulk.selectedCount(count)}
			clearLabel={m.list.bulk.clear}
			onClear={onClear}
		>
			<BulkMoveFolderMenu folders={folders} pending={pending} onSelect={(folderId) => onBulkMove(allIds, folderId)} />
			<Button
				variant="quiet"
				size="md"
				disabled={pending || publishIds.length === 0}
				onClick={() => onBulkPublish(publishIds)}
			>
				{copy.publish}
			</Button>
			<Button
				variant="quiet"
				size="md"
				disabled={pending || unpublishIds.length === 0}
				onClick={() => onBulkUnpublish(unpublishIds)}
			>
				{copy.unpublish}
			</Button>
			<Divider orientation="vertical" />
			<Button variant="danger" size="md" disabled={pending} onClick={() => onBulkTrash(allIds, hasPublished)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.bulk.toTrash}
			</Button>
		</BulkActionBar>
	);
}
