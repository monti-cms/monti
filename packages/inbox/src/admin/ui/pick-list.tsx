import { Button, CountBadge, type DropEdge, FieldList, FieldListItem, Icon, RowGrip } from "@monti-cms/ui";
import { ArrowDown, ArrowUp } from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import type { PickedItems } from "./use-picks.ts";

const edgeOf = (event: DragEvent): DropEdge => {
	const { top, height } = event.currentTarget.getBoundingClientRect();
	return event.clientY < top + height / 2 ? "before" : "after";
};

/** 합칠 차례대로 선 조각들. 끌거나 위아래 단추로 차례를 바꾼다. */
export function PickList({ picks }: { picks: PickedItems }) {
	const { m } = useInboxUi();
	const [from, setFrom] = useState<number>();
	const [over, setOver] = useState<{ index: number; edge: DropEdge }>();
	const listRef = useRef<HTMLDivElement>(null);
	const end = () => {
		setFrom(undefined);
		setOver(undefined);
	};
	const drop = () => {
		if (from !== undefined && over) {
			const slot = over.edge === "after" ? over.index + 1 : over.index;
			// 끌던 것이 빠지면 그 뒤의 자리는 하나씩 당겨진다.
			picks.move(from, slot > from ? slot - 1 : slot);
		}
		end();
	};
	const moveByButton = (index: number, next: number, direction: "up" | "down") => {
		picks.move(index, next);
		// 맨 위나 맨 아래에 닿아 누른 단추가 비활성화되면 반대쪽 단추로 초점을 옮겨 `body`로 빠지지 않게 한다.
		const edge = direction === "up" ? next === 0 : next === picks.items.length - 1;
		const id = picks.items[index]?.id;
		if (!edge || !id) return;
		const fallback = direction === "up" ? "down" : "up";
		requestAnimationFrame(() => {
			listRef.current?.querySelector<HTMLButtonElement>(`[data-pick-move="${CSS.escape(id)}:${fallback}"]`)?.focus();
		});
	};
	return (
		<div ref={listRef}>
			<FieldList>
				{picks.items.map((item, index) => {
					const name = nameOf(item, m);
					return (
						<FieldListItem
							key={item.id}
							draggable
							dragging={from === index}
							drop={from !== undefined && over?.index === index ? over.edge : undefined}
							onDragStart={(event) => {
								event.dataTransfer.effectAllowed = "move";
								setFrom(index);
							}}
							onDragOver={(event) => {
								if (from === undefined) return;
								event.preventDefault();
								setOver({ index, edge: edgeOf(event) });
							}}
							onDrop={drop}
							onDragEnd={end}
						>
							<span className="flex h-10 min-w-0 items-center gap-2.5">
								<RowGrip place="inline" label={m.reorder(name)} tabIndex={-1} />
								<CountBadge>{index + 1}</CountBadge>
								<span className="min-w-0 flex-1 truncate text-type-control">{name}</span>
								<span className="flex flex-none">
									<Button
										variant="quiet"
										size="xs"
										iconOnly
										data-pick-move={`${item.id}:up`}
										aria-label={m.moveUp(name)}
										disabled={index === 0}
										onClick={() => moveByButton(index, index - 1, "up")}
									>
										<Icon icon={ArrowUp} size="sm" />
									</Button>
									<Button
										variant="quiet"
										size="xs"
										iconOnly
										data-pick-move={`${item.id}:down`}
										aria-label={m.moveDown(name)}
										disabled={index === picks.items.length - 1}
										onClick={() => moveByButton(index, index + 1, "down")}
									>
										<Icon icon={ArrowDown} size="sm" />
									</Button>
								</span>
							</span>
						</FieldListItem>
					);
				})}
			</FieldList>
		</div>
	);
}
