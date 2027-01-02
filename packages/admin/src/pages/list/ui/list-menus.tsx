import { Button, ContextMenuItem, ContextMenuSeparator, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import {
	ArrowUpRight,
	Copy,
	FilePlus2,
	FolderInput,
	FolderPlus,
	MoreHorizontal,
	Plus,
	RotateCcw,
	Trash2,
	Upload,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Entry, Template } from "../../../data/types.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { type PublicationReview, publicationReview } from "../../../shared/api/publication-review.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { RowStatus } from "../model/rows.ts";

export interface EntryMenuActions {
	onOpenEntry: (entry: Entry) => void;
	onPublishEntry: (review: PublicationReview) => void;
	onUnpublishEntry: (review: PublicationReview) => void;
	onDuplicateEntry: (entry: Entry) => void;
	onMoveEntry: (entry: Entry) => void;
	onTrashEntry: (entry: Entry) => void;
}

export interface CanvasMenuActions {
	collectionLabel?: string;
	templates: readonly Template[];
	onCreateEntry: (templateId?: string) => void;
	onNewFolder: () => void;
}

type CreationMenuKind = "menu" | "context";

/** 목록 만들기 메뉴의 클릭은 헤더를 닫은 뒤, 우클릭은 기존 방식대로 실행한다. */
function CreateItem({ kind, children, run }: { kind: CreationMenuKind; children: ReactNode; run: () => void }) {
	return kind === "context" ? (
		<ContextMenuItem onClick={run}>{children}</ContextMenuItem>
	) : (
		<MenuItem onAfterClose={run}>{children}</MenuItem>
	);
}

/** 헤더와 빈 영역에서 같은 템플릿·폴더 만들기 동작을 제공한다. 기본 새 글은 헤더의 주 버튼이 맡는다. */
export function CanvasCreateItems({
	kind,
	collectionLabel,
	templates,
	onCreateEntry,
	onNewFolder,
}: CanvasMenuActions & { kind: CreationMenuKind }) {
	const m = useMessages();
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	return (
		<>
			{kind === "context" ? (
				<CreateItem kind={kind} run={() => onCreateEntry()}>
					<Icon icon={Plus} size="sm" />
					{collectionLabel ? m.list.createItem(collectionLabel) : m.list.create}
				</CreateItem>
			) : null}
			{templates.map((tpl) => (
				<CreateItem key={tpl.id} kind={kind} run={() => onCreateEntry(tpl.id)}>
					<Icon icon={FilePlus2} size="sm" />
					{m.list.fromTemplate(tpl.name)}
				</CreateItem>
			))}
			{kind === "context" || templates.length > 0 ? <Separator /> : null}
			<CreateItem kind={kind} run={onNewFolder}>
				<Icon icon={FolderPlus} size="sm" />
				{m.list.newFolder}
			</CreateItem>
		</>
	);
}

/** 메뉴를 여는 때의 언어·두 버전과 발행 가능 상태를 보존한다. 목록이 다시 읽혀도 열린 메뉴의 선택은 바뀌지 않는다. */
export function usePublicationMenu(entry: Entry, status: RowStatus) {
	const capture = () => ({ review: publicationReview(entry), status });
	const [reviewed, setReviewed] = useState(capture);
	return {
		...reviewed,
		onOpenChange: (open: boolean) => {
			if (open) setReviewed(capture());
		},
	};
}

/** 글 행/타일의 `Menu` 또는 `ContextMenu` 항목. 미번역 글에서는 발행·발행 취소를 숨긴다. */
export function EntryMenuItems({
	entry,
	review,
	status,
	kind,
	actions,
}: {
	entry: Entry;
	review: PublicationReview;
	status: RowStatus;
	kind: "menu" | "context";
	actions: EntryMenuActions;
}) {
	const m = useMessages();
	const copy = usePublishCopy();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	const canPublish = status === "draft" || status === "changed";
	const canUnpublish = status === "published" || status === "changed";
	return (
		<>
			<Item onClick={() => actions.onOpenEntry(entry)}>
				<Icon icon={ArrowUpRight} size="sm" />
				{m.list.open}
			</Item>
			{canPublish ? (
				<Item onClick={() => actions.onPublishEntry(review)}>
					<Icon icon={Upload} size="sm" />
					{copy.publish}
				</Item>
			) : null}
			{canUnpublish ? (
				<Item onClick={() => actions.onUnpublishEntry(review)}>
					<Icon icon={RotateCcw} size="sm" />
					{copy.unpublish}
				</Item>
			) : null}
			<Item onClick={() => actions.onDuplicateEntry(entry)}>
				<Icon icon={Copy} size="sm" />
				{m.list.duplicate}
			</Item>
			<Item onClick={() => actions.onMoveEntry(entry)}>
				<Icon icon={FolderInput} size="sm" />
				{m.list.bulk.move}
			</Item>
			<Separator />
			<Item danger onClick={() => actions.onTrashEntry(entry)}>
				<Icon icon={Trash2} size="sm" />
				{m.list.toTrash}
			</Item>
		</>
	);
}

/** 글 행·타일 우측의 `…` 더보기 드롭다운 메뉴. */
export function EntryMoreMenu({
	displayTitle,
	entry,
	status,
	actions,
	size = "sm",
}: {
	displayTitle: string;
	entry: Entry;
	status: RowStatus;
	actions: EntryMenuActions;
	size?: "xs" | "sm";
}) {
	const m = useMessages();
	const reviewed = usePublicationMenu(entry, status);
	return (
		<Menu
			align="end"
			onOpenChange={reviewed.onOpenChange}
			trigger={
				<Button variant="quiet" size={size} iconOnly aria-label={`${displayTitle} ${m.list.more}`}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<EntryMenuItems entry={entry} review={reviewed.review} status={reviewed.status} kind="menu" actions={actions} />
		</Menu>
	);
}
