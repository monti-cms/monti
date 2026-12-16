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
import { Icon } from "@monti-cms/ui";
import { FileText, Folder as FolderIcon } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { resolveRowStatus } from "../model/rows.ts";

const DragGuardContext = createContext<() => boolean>(() => false);

/** 방금 드래그를 마친 직후(150ms 안)라면 클릭 열기를 무시한다. */
function useSuppressClickAfterDrag(): () => boolean {
	return useContext(DragGuardContext);
}

interface EntryDragData {
	kind: "entry";
	ids: string[];
	label: string;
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
	const lastDragEndRef = useRef(0);
	const sensors = useSensors(
		useSensor(PointerSensor, {
			activationConstraint: { distance: 6 },
		}),
	);

	const handleDragStart = (event: DragStartEvent) => {
		const data = event.active.data.current as ActiveDragData | undefined;
		if (data?.kind === "entry") {
			setActiveDrag({ kind: "entry", count: data.ids.length, label: data.label });
		} else if (data?.kind === "folder-item") {
			setActiveDrag({ kind: "folder", count: 1, label: data.label });
		}
	};

	const handleDragEnd = (event: DragEndEvent) => {
		lastDragEndRef.current = Date.now();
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

	const shouldSuppressClick = useCallback(() => Date.now() - lastDragEndRef.current < 150, []);

	// dnd-kit은 끌기 직후의 클릭이 React에 닿기 전에 전파만 멈춘다. 제목 · 폴더 링크의 `href` 이동은 남으므로 더 바깥(window)에서 막는다.
	useEffect(() => {
		const cancelClickAfterDrag = (event: MouseEvent) => {
			if (shouldSuppressClick()) event.preventDefault();
		};
		window.addEventListener("click", cancelClickAfterDrag, { capture: true });
		return () => window.removeEventListener("click", cancelClickAfterDrag, { capture: true });
	}, [shouldSuppressClick]);

	return (
		<DragGuardContext.Provider value={shouldSuppressClick}>
			<DndContext
				sensors={sensors}
				collisionDetection={pointerWithin}
				onDragStart={handleDragStart}
				onDragCancel={() => {
					lastDragEndRef.current = Date.now();
					setActiveDrag(null);
				}}
				onDragEnd={handleDragEnd}
			>
				{children}
				<DragOverlay dropAnimation={null} modifiers={[snapOverlayToCursor]}>
					{activeDrag ? (
						<div
							data-slot="list-drag-overlay"
							data-monti-surface="popover"
							className="pointer-events-none inline-flex max-w-64 items-center gap-2 rounded-control bg-popover px-3 py-2 font-medium text-ink text-type-menu shadow-float"
						>
							<span className="shrink-0 text-ink-soft">
								<Icon icon={activeDrag.kind === "folder" ? FolderIcon : FileText} size="sm" />
							</span>
							<span className="truncate">{activeDrag.label}</span>
							{activeDrag.count > 1 ? (
								<span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 font-medium text-on-primary text-type-caption tabular-nums">
									{activeDrag.count}
								</span>
							) : null}
						</div>
					) : null}
				</DragOverlay>
			</DndContext>
		</DragGuardContext.Provider>
	);
}

/** 폴더 이동 링크 해시 주소를 만든다. */
export function folderHref(collection: string, folderId: string | null): string {
	return folderId
		? `#/c/${encodeURIComponent(collection)}?folder=${encodeURIComponent(folderId)}`
		: `#/c/${encodeURIComponent(collection)}`;
}

/** 글 행·시트 타일 공용 상태(제목·번역 상태·`@dnd-kit/core` 드래그 훅·드래그 직후 클릭 억제)를 묶는다. */
export function useEntryItemDrag({
	entry,
	selectedLocale,
	selected,
	selectedIds,
	untitled,
}: {
	entry: Entry;
	selectedLocale: string;
	selected: boolean;
	selectedIds: ReadonlySet<string>;
	untitled: string;
}) {
	const rawTitle = titleOf(entry).trim();
	const displayTitle = rawTitle.length > 0 ? rawTitle : untitled;
	const { status, isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);
	const suppressClick = useSuppressClickAfterDrag();
	const ids = selected && selectedIds.size > 0 ? [...selectedIds] : [entry.id];
	const { listeners, setNodeRef, isDragging } = useDraggable({
		id: `entry:${entry.id}`,
		data: { kind: "entry", ids, label: displayTitle } satisfies EntryDragData,
	});
	return { rawTitle, displayTitle, status, isFallback, sourceLocale, listeners, setNodeRef, isDragging, suppressClick };
}

/** 폴더 행·상위 폴더 행·시트 폴더 타일을 `@dnd-kit/core` 드롭 대상으로 등록한다. */
export function useFolderDroppable(dropKey: string, folderId: string | null) {
	const data: FolderDropData = { kind: "folder", folderId };
	return useDroppable({ id: `folder:${dropKey}`, data });
}

/** 폴더 행·시트 폴더 타일을 드래그(다른 폴더로 이동)와 드롭(글·폴더 받기) 양쪽에 등록한다. */
export function useFolderDragAndDrop(folder: Folder) {
	const suppressClick = useSuppressClickAfterDrag();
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
	return { setNodeRef, listeners, isOver: isOver && !isDragging, isDragging, suppressClick };
}
