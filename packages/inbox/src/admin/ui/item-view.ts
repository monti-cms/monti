import type { MouseEvent, ReactNode } from "react";
import type { InboxStatus } from "../../types.ts";
import type { InboxListItem } from "./client.ts";
import type { ItemMenuActions } from "./item-menu.tsx";
import type { PickedItems } from "./use-picks.ts";

/** 조각 목록을 그리는 두 보기(메이슨리 · 리스트)가 함께 받는 것. */
export interface ItemsViewProps {
	items: readonly InboxListItem[];
	picks: PickedItems;
	onOpen: (id: string) => void;
	menuActions?: ItemMenuActions;
	menuDisabled?: boolean;
	status?: InboxStatus;
	selectedTags?: readonly string[];
	onToggleTag?: (tag: string) => void;
	onClearTags?: () => void;
	/** 필터 결과가 비었을 때 표 머리(`<thead>`)를 유지한 채 아래쪽에 표시할 빈 상태 안내. */
	emptyState?: ReactNode;
}

/** 조각을 눌렀을 때: 고르는 중이거나 Cmd/Ctrl을 누르고 있으면 고르고, 아니면 연다. Shift · Alt 누름은 브라우저에 맡긴다. */
export function activateItem(event: MouseEvent, item: InboxListItem, { picks, onOpen }: Omit<ItemsViewProps, "items">) {
	if (event.shiftKey || event.altKey) return;
	event.preventDefault();
	if (picks.picking || event.metaKey || event.ctrlKey) picks.toggle(item);
	else onOpen(item.id);
}
