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
import { FileText } from "lucide-react";
import { createContext, type ReactNode, useContext, useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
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

interface FolderDropData {
	kind: "folder";
	folderId: string | null;
}

interface ActiveDragState {
	ids: string[];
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
}: {
	children: ReactNode;
	onDropEntriesOnFolder: (entryIds: string[], folderId: string | null) => void;
}) {
	const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
	const lastDragEndRef = useRef(0);
	const sensors = useSensors(
		useSensor(PointerSensor, {
			activationConstraint: { distance: 6 },
		}),
	);

	const handleDragStart = (event: DragStartEvent) => {
		const data = event.active.data.current as EntryDragData | undefined;
		if (data?.kind === "entry") {
			setActiveDrag({ ids: data.ids, label: data.label });
		}
	};

	const handleDragEnd = (event: DragEndEvent) => {
		lastDragEndRef.current = Date.now();
		const activeData = event.active.data.current as EntryDragData | undefined;
		const overData = event.over?.data.current as FolderDropData | undefined;
		setActiveDrag(null);
		if (activeData?.kind === "entry" && overData?.kind === "folder" && activeData.ids.length > 0) {
			onDropEntriesOnFolder(activeData.ids, overData.folderId);
		}
	};

	const shouldSuppressClick = () => Date.now() - lastDragEndRef.current < 150;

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
							data-monti-level="2"
							className="pointer-events-none inline-flex max-w-64 items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 font-medium text-ink text-type-menu shadow-2"
						>
							<span className="shrink-0 text-muted">
								<Icon icon={FileText} size="sm" />
							</span>
							<span className="truncate">{activeDrag.label}</span>
							{activeDrag.ids.length > 1 ? (
								<span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 font-medium text-on-primary text-type-caption tabular-nums">
									{activeDrag.ids.length}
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
	const { listeners, setNodeRef } = useDraggable({
		id: `entry:${entry.id}`,
		data: { kind: "entry", ids, label: displayTitle } satisfies EntryDragData,
	});
	return { rawTitle, displayTitle, status, isFallback, sourceLocale, listeners, setNodeRef, suppressClick };
}

/** 폴더 행·상위 폴더 행·시트 폴더 타일을 `@dnd-kit/core` 드롭 대상으로 등록한다. */
export function useFolderDroppable(dropKey: string, folderId: string | null) {
	const data: FolderDropData = { kind: "folder", folderId };
	return useDroppable({ id: `folder:${dropKey}`, data });
}
