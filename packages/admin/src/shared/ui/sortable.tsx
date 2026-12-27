import {
	type CollisionDetection,
	DndContext,
	type DragEndEvent,
	PointerSensor,
	useDndContext,
	useDraggable,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import type { DropEdge } from "@monti-cms/ui";
import type { KeyboardEvent, ReactNode } from "react";
import type { DragMessages } from "../i18n/ko.ts";
import { swallowClickOfThisPress } from "./swallow-click.ts";

// 손잡이(`RowGrip`)를 끌거나 위아래 화살표로 차례를 바꾸는 세로 목록. 같은 묶음 안에서만 움직인다.

interface SortableData {
	group: string;
	index: number;
}

/** 보통의 누름은 손잡이를 누른 것이고, 6px 넘게 움직여야 끌기가 시작된다. 그릴 때마다 새로 만들면 모든 줄이 다시 그려진다. */
const POINTER_OPTIONS = { activationConstraint: { distance: 6 } };

const dataOf = (item: { data: { current?: unknown } }) => item.data.current as SortableData;

/** 포인터의 높이만 보고, 같은 묶음에서 놓으면 서게 될 자리의 항목을 고른다. */
const landingItem: CollisionDetection = ({ active, droppableContainers, droppableRects, pointerCoordinates }) => {
	if (pointerCoordinates === null) return [];
	const { group, index: from } = dataOf(active);
	const siblings = droppableContainers
		.filter((container) => !container.disabled && dataOf(container).group === group)
		.sort((a, b) => dataOf(a).index - dataOf(b).index);
	const isAbove = ({ id }: { id: string | number }) => {
		const rect = droppableRects.get(id);
		return rect !== undefined && pointerCoordinates.y < rect.top + rect.height / 2;
	};
	const gap = siblings.findIndex(isAbove);
	const slot = gap < 0 ? siblings.length : gap;
	const landing = siblings[slot > from ? slot - 1 : slot];
	return landing ? [{ id: landing.id }] : [];
};

interface SortableAreaProps {
	messages: DragMessages;
	/** 스크린 리더에 읽을 항목 이름. */
	nameOf: (id: string) => string;
	/** `id`를 묶음 안에서 `delta`칸 옮긴다. */
	onMove: (id: string, delta: number) => void;
	children: ReactNode;
}

/** 차례를 바꾸는 목록 하나. 안의 항목은 `useSortableItem`으로 잇는다. */
export function SortableArea({ messages, nameOf, onMove, children }: SortableAreaProps) {
	const sensors = useSensors(useSensor(PointerSensor, POINTER_OPTIONS));
	const nameOfItem = (item: { id: string | number }) => nameOf(String(item.id));
	const handleDragEnd = ({ active, over }: DragEndEvent) => {
		if (over && over.id !== active.id) onMove(String(active.id), dataOf(over).index - dataOf(active).index);
	};
	return (
		<DndContext
			sensors={sensors}
			collisionDetection={landingItem}
			accessibility={{
				screenReaderInstructions: { draggable: messages.instructions },
				announcements: {
					onDragStart: ({ active }) => messages.pickedUp(nameOfItem(active)),
					onDragOver: ({ active, over }) =>
						over ? messages.movedOver(nameOfItem(active), nameOfItem(over)) : undefined,
					onDragEnd: ({ active, over }) =>
						over && over.id !== active.id
							? messages.dropped(nameOfItem(active), nameOfItem(over))
							: messages.cancelled(nameOfItem(active)),
					onDragCancel: ({ active }) => messages.cancelled(nameOfItem(active)),
				},
			}}
			onDragStart={swallowClickOfThisPress}
			onDragEnd={handleDragEnd}
		>
			{children}
		</DndContext>
	);
}

/** 목록 항목 하나를 잇는다. `item`은 줄 상자에, `grip`은 손잡이에 그대로 넘긴다. */
export function useSortableItem(
	{ id, group, index }: SortableData & { id: string },
	onMove: (id: string, delta: number) => void,
) {
	const data: SortableData = { group, index };
	const drag = useDraggable({ id, data });
	const drop = useDroppable({ id, data });
	const { active } = useDndContext();
	const edge: DropEdge | undefined =
		drop.isOver && active && active.id !== id ? (dataOf(active).index < index ? "after" : "before") : undefined;
	return {
		item: { ref: drop.setNodeRef, dragging: drag.isDragging, drop: edge },
		grip: {
			ref: drag.setNodeRef,
			"aria-describedby": drag.attributes["aria-describedby"],
			...drag.listeners,
			onKeyDown: (event: KeyboardEvent) => {
				if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
				event.preventDefault();
				onMove(id, event.key === "ArrowUp" ? -1 : 1);
			},
		},
	};
}
