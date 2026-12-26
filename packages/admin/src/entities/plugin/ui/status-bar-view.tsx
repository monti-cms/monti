import {
	DndContext,
	type DragEndEvent,
	DragOverlay,
	type DragStartEvent,
	PointerSensor,
	pointerWithin,
	useDraggable,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { MontiLauncher, StatusBar, StatusBarButton } from "@monti-cms/ui";
import { ListChecks } from "lucide-react";
import { type KeyboardEvent, type MutableRefObject, useRef, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import { swallowClickOfThisPress } from "../../../shared/ui/swallow-click.ts";
import { useOptionalAiDock } from "../../ai/api/ai-dock.tsx";
import { usePluginApi } from "../api/plugin-api.ts";
import { type ResolvedStatusBarItem, reorderStatusBarKeys } from "../model/status-bar.ts";
import type { AdminStatusBarItem } from "../plugin.ts";
import { PluginErrorBoundary } from "./plugin-error-boundary.tsx";
import { useStatusBarActions, useStatusBarState } from "./status-bar-store.tsx";

// 앱 공통 상태 줄: 왼쪽은 지금 화면이 꽂은 언어 메뉴와 발행 상태, 오른쪽은 끌어 놓아 차례를 바꾸는 플러그인 단추,
// 편집 화면의 `확인할 일`, 맨 끝의 Monti 단추.

function positiveBadge(value: number | undefined): number | undefined {
	return value !== undefined && value > 0 ? value : undefined;
}

const hookIds = new WeakMap<object, number>();
let nextHookId = 1;
function badgeBoundaryKey(fn: object): number {
	const existing = hookIds.get(fn);
	if (existing !== undefined) return existing;
	const id = nextHookId++;
	hookIds.set(fn, id);
	return id;
}

/** 끌어 옮길 수 있는 플러그인 단추의 기본 렌더. 배지 숫자는 상위에서 격리해 받는다. */
function PluginButtonBase({
	resolved,
	badgeCount,
	onStepMove,
}: {
	resolved: ResolvedStatusBarItem<AdminStatusBarItem>;
	badgeCount?: number;
	onStepMove: (key: string, delta: -1 | 1) => void;
}) {
	const { popup } = useStatusBarState();
	const { toggle } = useStatusBarActions();
	const drag = useDraggable({ id: resolved.key });
	const drop = useDroppable({ id: resolved.key });
	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		event.preventDefault();
		onStepMove(resolved.key, event.key === "ArrowLeft" ? -1 : 1);
	};
	return (
		<StatusBarButton
			ref={(element) => {
				drag.setNodeRef(element);
				drop.setNodeRef(element);
			}}
			{...drag.listeners}
			icon={resolved.item.icon}
			label={resolved.label}
			badgeCount={positiveBadge(badgeCount)}
			active={popup === `plugin:${resolved.key}`}
			dragging={drag.isDragging}
			onKeyDown={handleKeyDown}
			onClick={() => toggle(`plugin:${resolved.key}`)}
		/>
	);
}

function PluginButtonWithBadge({
	resolved,
	onStepMove,
	badgesRef,
}: {
	resolved: ResolvedStatusBarItem<AdminStatusBarItem>;
	onStepMove: (key: string, delta: -1 | 1) => void;
	badgesRef: MutableRefObject<Map<string, number | undefined>>;
}) {
	const api = usePluginApi();
	const { context } = useStatusBarState();
	const badgeCount = resolved.item.useBadge?.(api, context);
	badgesRef.current.set(resolved.key, badgeCount);
	return <PluginButtonBase resolved={resolved} badgeCount={badgeCount} onStepMove={onStepMove} />;
}

function PluginButtonFallback({
	resolved,
	onStepMove,
	badgesRef,
}: {
	resolved: ResolvedStatusBarItem<AdminStatusBarItem>;
	onStepMove: (key: string, delta: -1 | 1) => void;
	badgesRef: MutableRefObject<Map<string, number | undefined>>;
}) {
	badgesRef.current.delete(resolved.key);
	return <PluginButtonBase resolved={resolved} onStepMove={onStepMove} />;
}

/** 플러그인 단추 하나. `useBadge`에서 오류가 나도 단추와 팝업은 유지하고 배지만 숨긴다. */
function PluginButton({
	resolved,
	onStepMove,
	badgesRef,
}: {
	resolved: ResolvedStatusBarItem<AdminStatusBarItem>;
	onStepMove: (key: string, delta: -1 | 1) => void;
	badgesRef: MutableRefObject<Map<string, number | undefined>>;
}) {
	if (resolved.item.useBadge === undefined) {
		badgesRef.current.delete(resolved.key);
		return <PluginButtonBase resolved={resolved} onStepMove={onStepMove} />;
	}
	return (
		<PluginErrorBoundary
			key={badgeBoundaryKey(resolved.item.useBadge)}
			fallback={<PluginButtonFallback resolved={resolved} onStepMove={onStepMove} badgesRef={badgesRef} />}
		>
			<PluginButtonWithBadge resolved={resolved} onStepMove={onStepMove} badgesRef={badgesRef} />
		</PluginErrorBoundary>
	);
}

/** 플러그인 단추들. 끌어 놓거나 Alt+좌우 화살표로 옮기면 보이는 단추의 새 차례 뒤에 지금 숨은 단추의 저장된 차례를 이어 저장한다. */
function PluginButtons() {
	const m = useMessages();
	const { items } = useStatusBarState();
	const [prefs, setPrefs] = usePref("statusBarTools");
	const [draggingKey, setDraggingKey] = useState<string | null>(null);
	const badgesRef = useRef(new Map<string, number | undefined>());
	// 보통의 누름은 바로 단추를 누른 것이고, 6px 넘게 움직여야 끌기가 시작된다.
	const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
	const labelOf = (id: string | number) => items.find((item) => item.key === String(id))?.label ?? String(id);
	const commitMove = (activeKey: string, overKey: string) => {
		const keys = items.map((item) => item.key);
		const moved = reorderStatusBarKeys(keys, activeKey, overKey);
		const hidden = prefs.order.filter((key) => !keys.includes(key));
		setPrefs({ ...prefs, order: [...moved, ...hidden] });
	};
	const handleStepMove = (key: string, delta: -1 | 1) => {
		const index = items.findIndex((item) => item.key === key);
		const target = items[index + delta];
		if (index < 0 || !target) return;
		commitMove(key, target.key);
	};
	const handleDragStart = (event: DragStartEvent) => {
		swallowClickOfThisPress();
		setDraggingKey(String(event.active.id));
	};
	const handleDragEnd = ({ active, over }: DragEndEvent) => {
		setDraggingKey(null);
		if (!over) return;
		commitMove(String(active.id), String(over.id));
	};
	const activeDrag = draggingKey ? items.find((item) => item.key === draggingKey) : undefined;
	return (
		<DndContext
			sensors={sensors}
			collisionDetection={pointerWithin}
			accessibility={{
				screenReaderInstructions: { draggable: m.statusBar.drag.instructions },
				announcements: {
					onDragStart: ({ active }) => m.statusBar.drag.pickedUp(labelOf(active.id)),
					onDragOver: ({ active, over }) =>
						over ? m.statusBar.drag.movedOver(labelOf(active.id), labelOf(over.id)) : undefined,
					onDragEnd: ({ active, over }) =>
						over
							? m.statusBar.drag.dropped(labelOf(active.id), labelOf(over.id))
							: m.statusBar.drag.cancelled(labelOf(active.id)),
					onDragCancel: ({ active }) => m.statusBar.drag.cancelled(labelOf(active.id)),
				},
			}}
			onDragStart={handleDragStart}
			onDragCancel={() => setDraggingKey(null)}
			onDragEnd={handleDragEnd}
		>
			{items.map((resolved) => (
				<PluginButton key={resolved.key} resolved={resolved} onStepMove={handleStepMove} badgesRef={badgesRef} />
			))}
			<DragOverlay dropAnimation={null}>
				{activeDrag ? (
					<StatusBarButton
						icon={activeDrag.item.icon}
						label={activeDrag.label}
						badgeCount={positiveBadge(badgesRef.current.get(activeDrag.key))}
						active
					/>
				) : null}
			</DragOverlay>
		</DndContext>
	);
}

/** 흰 판 아래 틀 위 상태 줄. 화면을 옮겨도 같은 자리에 하나만 선다. */
export function StatusBarView() {
	const m = useMessages();
	const ai = useOptionalAiDock();
	const { items, issues, popup } = useStatusBarState();
	const { toggle, setStartSlot } = useStatusBarActions();
	const hasButtons = items.length > 0 || issues !== null;
	return (
		<div data-slot="status-bar-host" className="flex-none px-2">
			<StatusBar
				start={<div ref={setStartSlot} className="contents" />}
				plugins={
					hasButtons ? (
						<>
							<PluginButtons />
							{issues === null ? null : (
								<StatusBarButton
									icon={ListChecks}
									label={m.statusBar.issues}
									badgeCount={issues.count}
									badgeTone={issues.warning ? "warning" : "neutral"}
									active={popup === "issues"}
									onClick={() => toggle("issues")}
								/>
							)}
						</>
					) : undefined
				}
				assistant={
					<MontiLauncher active={popup === "monti"} badgeCount={ai?.pending} onClick={() => toggle("monti")} />
				}
			/>
		</div>
	);
}
