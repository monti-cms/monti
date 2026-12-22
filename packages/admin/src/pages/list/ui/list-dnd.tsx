import {
	DndContext,
	type DragEndEvent,
	DragOverlay,
	type DragStartEvent,
	type Modifier,
	PointerSensor,
	pointerWithin,
	useDraggable,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { DragPreview } from "@monti-cms/ui";
import { FileText, Folder as FolderIcon } from "lucide-react";
import { type ReactNode, useCallback, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { swallowClickOfThisPress } from "../../../shared/ui/swallow-click.ts";
import { resolveRowStatus } from "../model/rows.ts";
import type { EntryMenuActions } from "./list-menus.tsx";

interface EntryDragData {
	kind: "entry";
	ids: string[];
	label: string;
}

/** 표의 줄과 시트의 타일이 같이 받는 글 한 편. */
export interface EntryItemProps {
	collection: string;
	entry: Entry;
	selectedLocale: string;
	selected: boolean;
	selectedIds: ReadonlySet<string>;
	/** 원문이 바뀐 번역인지. */
	outdated: boolean;
	actions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean) => void;
}

interface FolderDragData {
	kind: "folder-item";
	folderId: string;
	label: string;
}

type ActiveDragData = EntryDragData | FolderDragData;

interface FolderDropData {
	kind: "folder";
	folderId: string | null;
}

interface ActiveDragState {
	kind: "entry" | "folder";
	count: number;
	label: string;
}

const snapOverlayToCursor: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
	if (!draggingNodeRect || !activatorEvent || !("clientX" in activatorEvent) || !("clientY" in activatorEvent)) {
		return transform;
	}
	const clientX = Number(activatorEvent.clientX);
	const clientY = Number(activatorEvent.clientY);
	if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return transform;
	return {
		...transform,
		x: transform.x + (clientX - draggingNodeRect.left) + 12,
		y: transform.y + (clientY - draggingNodeRect.top) - 18,
	};
};

/** 목록 표·시트 그리드 공용 `@dnd-kit/core` 컨텍스트와 플로팅 드래그 미리보기. */
export function ListDndProvider({
	children,
	onDropEntriesOnFolder,
	onDropFolderOnFolder,
}: {
	children: ReactNode;
	onDropEntriesOnFolder: (entryIds: string[], folderId: string | null) => void;
	onDropFolderOnFolder?: (folderId: string, targetParentId: string | null) => void;
}) {
	const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
	const sensors = useSensors(
		useSensor(PointerSensor, {
			activationConstraint: { distance: 6 },
		}),
	);

	const handleDragStart = (event: DragStartEvent) => {
		swallowClickOfThisPress();
		const data = event.active.data.current as ActiveDragData | undefined;
		if (data?.kind === "entry") {
			setActiveDrag({ kind: "entry", count: data.ids.length, label: data.label });
		} else if (data?.kind === "folder-item") {
			setActiveDrag({ kind: "folder", count: 1, label: data.label });
		}
	};

	const handleDragEnd = (event: DragEndEvent) => {
		const activeData = event.active.data.current as ActiveDragData | undefined;
		const overData = event.over?.data.current as FolderDropData | undefined;
		setActiveDrag(null);
		if (overData?.kind !== "folder") return;
		if (activeData?.kind === "entry" && activeData.ids.length > 0) {
			onDropEntriesOnFolder(activeData.ids, overData.folderId);
		} else if (activeData?.kind === "folder-item" && activeData.folderId !== overData.folderId) {
			onDropFolderOnFolder?.(activeData.folderId, overData.folderId);
		}
	};

	return (
		<DndContext
			sensors={sensors}
			collisionDetection={pointerWithin}
			onDragStart={handleDragStart}
			onDragCancel={() => setActiveDrag(null)}
			onDragEnd={handleDragEnd}
		>
			{children}
			<DragOverlay dropAnimation={null} modifiers={[snapOverlayToCursor]}>
				{activeDrag ? (
					<DragPreview
						slot="list-drag-overlay"
						icon={activeDrag.kind === "folder" ? FolderIcon : FileText}
						label={activeDrag.label}
						count={activeDrag.count}
					/>
				) : null}
			</DragOverlay>
		</DndContext>
	);
}

/** 폴더 이동 링크 해시 주소를 만든다. */
export function folderHref(collection: string, folderId: string | null): string {
	return folderId
		? `#/c/${encodeURIComponent(collection)}?folder=${encodeURIComponent(folderId)}`
		: `#/c/${encodeURIComponent(collection)}`;
}

/** 글 행·시트 타일 공용 상태(제목·상태와 그 이름·`@dnd-kit/core` 드래그 훅)를 묶는다. */
export function useEntryItemDrag({
	entry,
	selectedLocale,
	selected,
	selectedIds,
}: Pick<EntryItemProps, "entry" | "selectedLocale" | "selected" | "selectedIds">) {
	const m = useMessages();
	const { statusLabels } = usePublishCopy();
	const rawTitle = titleOf(entry).trim();
	const displayTitle = rawTitle.length > 0 ? rawTitle : m.list.untitled;
	const { status, isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);
	const ids = selected && selectedIds.size > 0 ? [...selectedIds] : [entry.id];
	const { listeners, setNodeRef, isDragging } = useDraggable({
		id: `entry:${entry.id}`,
		data: { kind: "entry", ids, label: displayTitle } satisfies EntryDragData,
	});
	const statusLabel = statusLabels[status];
	return { rawTitle, displayTitle, status, statusLabel, isFallback, sourceLocale, listeners, setNodeRef, isDragging };
}

/** 폴더 행·상위 폴더 행·시트 폴더 타일을 `@dnd-kit/core` 드롭 대상으로 등록한다. */
export function useFolderDroppable(dropKey: string, folderId: string | null) {
	const data: FolderDropData = { kind: "folder", folderId };
	return useDroppable({ id: `folder:${dropKey}`, data });
}

/** 폴더 행·시트 폴더 타일을 드래그(다른 폴더로 이동)와 드롭(글·폴더 받기) 양쪽에 등록한다. */
export function useFolderDragAndDrop(folder: Folder) {
	const dragData: FolderDragData = { kind: "folder-item", folderId: folder.id, label: folder.name };
	const dropData: FolderDropData = { kind: "folder", folderId: folder.id };
	const {
		listeners,
		setNodeRef: setDragRef,
		isDragging,
	} = useDraggable({
		id: `folder-drag:${folder.id}`,
		data: dragData,
	});
	const { setNodeRef: setDropRef, isOver } = useDroppable({
		id: `folder:${folder.id}`,
		data: dropData,
	});
	const setNodeRef = useCallback(
		(node: HTMLElement | null) => {
			setDragRef(node);
			setDropRef(node);
		},
		[setDragRef, setDropRef],
	);
	return { setNodeRef, listeners, isOver: isOver && !isDragging, isDragging };
}
