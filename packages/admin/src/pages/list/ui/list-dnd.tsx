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
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import type { Entry, Folder, Schema } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { swallowClickOfThisPress } from "../../../shared/ui/swallow-click.ts";
import { resolveRowStatus } from "../model/rows.ts";
import type { EntryMenuActions } from "./list-menus.tsx";

/** 줄이나 타일 하나가 끌기에 등록하는 것. 고른 것은 담지 않아, 다른 것을 고를 때 다시 그려지지 않는다. */
interface DragData {
	kind: "entry" | "folder";
	id: string;
	label: string;
}

/** 끌고 있는 것. 고른 것을 끌면 함께 고른 폴더와 글이 모두 따라온다. */
interface ActiveDrag extends DragData {
	ids: readonly string[];
}

/** 지금 끌고 있는 것. 끌기를 시작하고 끝낼 때만 바뀐다. */
const ActiveDragContext = createContext<ActiveDrag | null>(null);

/** 그릴 때마다 새로 만들면 끌 수 있는 모든 줄이 다시 그려진다. */
const POINTER_OPTIONS = { activationConstraint: { distance: 6 } };

/** 표의 줄과 시트의 타일이 같이 받는 글 한 편. */
export interface EntryItemProps {
	collection: string;
	entry: Entry;
	schema?: Schema;
	selectedLocale: string;
	selected: boolean;
	/** 원문이 바뀐 번역인지. */
	outdated: boolean;
	actions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
}

interface FolderDropData {
	kind: "folder";
	folderId: string | null;
}

/** 폴더를 제 안에 놓을 수는 없다. 화면에는 형제 폴더와 상위 폴더만 서서, 끌고 있는 폴더 자신만 막으면 하위 폴더에도 놓이지 않는다. */
const canDrop = (drag: ActiveDrag | null, folderId: string | null) =>
	drag !== null && (folderId === null || !drag.ids.includes(folderId));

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
	selectedIds,
	children,
	onDrop,
}: {
	selectedIds: ReadonlySet<string>;
	children: ReactNode;
	/** 끌던 폴더와 글을 폴더(`null`은 최상위) 위에 놓았다. */
	onDrop: (ids: readonly string[], folderId: string | null) => void;
}) {
	const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
	// 끄는 동안 스크롤하면 끌던 줄이 화면에서 벗어나 사라질 수 있어, 시작할 때의 것을 지녀 놓을 때 쓴다.
	const dragRef = useRef<ActiveDrag | null>(null);
	const selectedIdsRef = useRef(selectedIds);
	selectedIdsRef.current = selectedIds;
	const sensors = useSensors(useSensor(PointerSensor, POINTER_OPTIONS));

	const setDrag = (next: ActiveDrag | null) => {
		dragRef.current = next;
		setActiveDrag(next);
	};

	const handleDragStart = (event: DragStartEvent) => {
		swallowClickOfThisPress();
		const data = event.active.data.current as DragData | undefined;
		const picked = selectedIdsRef.current;
		setDrag(data ? { ...data, ids: picked.has(data.id) ? [...picked] : [data.id] } : null);
	};

	const handleDragEnd = (event: DragEndEvent) => {
		const drag = dragRef.current;
		const overData = event.over?.data.current as FolderDropData | undefined;
		setDrag(null);
		if (overData?.kind !== "folder" || !drag || !canDrop(drag, overData.folderId)) return;
		onDrop(drag.ids, overData.folderId);
	};

	return (
		<DndContext
			sensors={sensors}
			collisionDetection={pointerWithin}
			onDragStart={handleDragStart}
			onDragCancel={() => setDrag(null)}
			onDragEnd={handleDragEnd}
		>
			<ActiveDragContext value={activeDrag}>{children}</ActiveDragContext>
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

/** 목록에서 이 폴더를 여는 관리자 안의 자리. */
export function folderPath(collection: string, folderId: string | null): string {
	return folderId
		? `/c/${encodeURIComponent(collection)}?folder=${encodeURIComponent(folderId)}`
		: `/c/${encodeURIComponent(collection)}`;
}

/** 글 행·시트 타일 공용 상태(제목·상태와 그 이름·`@dnd-kit/core` 드래그 훅)를 묶는다. */
export function useEntryItemDrag({
	entry,
	schema,
	selectedLocale,
}: Pick<EntryItemProps, "entry" | "schema" | "selectedLocale">) {
	const m = useMessages();
	const { statusLabels } = usePublishCopy();
	const rawTitle = titleOf(entry, schema).trim();
	const displayTitle = rawTitle.length > 0 ? rawTitle : m.list.untitled;
	const { status, isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);
	const { listeners, setNodeRef, isDragging } = useDraggable({
		id: `entry:${entry.id}`,
		data: { kind: "entry", id: entry.id, label: displayTitle } satisfies DragData,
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
	const dragData: DragData = { kind: "folder", id: folder.id, label: folder.name };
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
	const activeDrag = useContext(ActiveDragContext);
	return { setNodeRef, listeners, isOver: isOver && canDrop(activeDrag, folder.id), isDragging };
}
