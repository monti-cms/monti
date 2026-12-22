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

/** 끌고 있는 것. 고른 줄을 끌면 함께 고른 폴더와 글이 모두 따라온다. */
interface DragData {
	kind: "entry" | "folder";
	ids: string[];
	label: string;
}

const draggedIds = (id: string, selectedIds: ReadonlySet<string>) => (selectedIds.has(id) ? [...selectedIds] : [id]);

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

interface FolderDropData {
	kind: "folder";
	folderId: string | null;
}

/** 폴더를 제 안에 놓을 수는 없다. 화면에는 형제 폴더와 상위 폴더만 서서, 끌고 있는 폴더 자신만 막으면 하위 폴더에도 놓이지 않는다. */
const canDrop = (drag: DragData | undefined, folderId: string | null) =>
	drag !== undefined && (folderId === null || !drag.ids.includes(folderId));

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
	onDrop,
}: {
	children: ReactNode;
	/** 끌던 폴더와 글을 폴더(`null`은 최상위) 위에 놓았다. */
	onDrop: (ids: readonly string[], folderId: string | null) => void;
}) {
	const [activeDrag, setActiveDrag] = useState<DragData | null>(null);
	const sensors = useSensors(
		useSensor(PointerSensor, {
			activationConstraint: { distance: 6 },
		}),
	);

	const handleDragStart = (event: DragStartEvent) => {
		swallowClickOfThisPress();
		setActiveDrag((event.active.data.current as DragData | undefined) ?? null);
	};

	const handleDragEnd = (event: DragEndEvent) => {
		const drag = event.active.data.current as DragData | undefined;
		const overData = event.over?.data.current as FolderDropData | undefined;
		setActiveDrag(null);
		if (overData?.kind !== "folder" || !drag || !canDrop(drag, overData.folderId)) return;
		onDrop(drag.ids, overData.folderId);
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
						count={activeDrag.ids.length}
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
	selectedIds,
}: Pick<EntryItemProps, "entry" | "selectedLocale" | "selectedIds">) {
	const m = useMessages();
	const { statusLabels } = usePublishCopy();
	const rawTitle = titleOf(entry).trim();
	const displayTitle = rawTitle.length > 0 ? rawTitle : m.list.untitled;
	const { status, isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);
	const { listeners, setNodeRef, isDragging } = useDraggable({
		id: `entry:${entry.id}`,
		data: { kind: "entry", ids: draggedIds(entry.id, selectedIds), label: displayTitle } satisfies DragData,
	});
	const statusLabel = statusLabels[status];
	return { rawTitle, displayTitle, status, statusLabel, isFallback, sourceLocale, listeners, setNodeRef, isDragging };
}

/** 폴더 행·상위 폴더 행·시트 폴더 타일을 `@dnd-kit/core` 드롭 대상으로 등록한다. */
export function useFolderDroppable(dropKey: string, folderId: string | null) {
	const data: FolderDropData = { kind: "folder", folderId };
	return useDroppable({ id: `folder:${dropKey}`, data });
}

/** 폴더 행·시트 폴더 타일을 드래그(다른 폴더로 이동)와 드롭(글·폴더 받기) 양쪽에 등록한다. 폴더 타일은 고를 수 없어 `selectedIds`를 주지 않는다. */
export function useFolderDragAndDrop(folder: Folder, selectedIds: ReadonlySet<string> = new Set()) {
	const dragData: DragData = { kind: "folder", ids: draggedIds(folder.id, selectedIds), label: folder.name };
	const dropData: FolderDropData = { kind: "folder", folderId: folder.id };
	const {
		listeners,
		setNodeRef: setDragRef,
		isDragging,
	} = useDraggable({
		id: `folder-drag:${folder.id}`,
		data: dragData,
	});
	const {
		setNodeRef: setDropRef,
		isOver,
		active,
	} = useDroppable({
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
	const droppable = canDrop(active?.data.current as DragData | undefined, folder.id);
	return { setNodeRef, listeners, isOver: isOver && droppable, isDragging };
}
