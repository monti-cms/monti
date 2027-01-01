import { useUnsavedGuard } from "@monti-cms/admin";
import { Banner, Button, ConfirmDialog, Dialog } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { neighborsOf } from "../model/neighbors.ts";
import type { InboxDetail } from "./client.ts";
import { ContentSkeleton, DetailContent, LoadFailure } from "./detail-content.tsx";
import { SideDetails, SideTools, StepBar, TrayToggle } from "./detail-side.tsx";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession, ItemState } from "./item-session.ts";
import { nameOf } from "./item-text.ts";
import { itemOptions } from "./queries.ts";
import { useArrowSteps } from "./use-arrow-steps.ts";
import { useDraftTray } from "./use-draft-tray.ts";
import { useItemActions } from "./use-item-actions.ts";
import { useItemSession } from "./use-item-session.ts";

export interface DetailDialogProps {
	id: string;
	/** 지금 목록에 보이는 조각들. 이 차례대로 앞뒤로 넘긴다. */
	ids: readonly string[];
	/** 버려도 되는 것을 확인한 뒤 창을 닫는다. */
	onClosed: () => void;
	/** 버려도 되는 것을 확인한 뒤 창을 연 채 다른 조각으로 바꾼다. */
	onMoved: (id: string) => void;
	/** 보관 · 복원 · 삭제처럼 조각이 현재 목록에서 빠졌을 때 알린다. */
	onMutated?: (id: string) => void;
	/** 저장 · 고정처럼 조각이 바뀌었을 때 새 값을 알린다. */
	onSaved?: (item: InboxDetail) => void;
	/** 다른 조각을 열기 전에 저장하지 않은 변경을 버려도 되는지 묻는 함수를 여기에 둔다. */
	leave: RefObject<() => Promise<boolean>>;
}

/** 모달이 열린 동안 본문 편집기 바깥(헤더 · 배경 포함)에 파일을 놓아도 브라우저가 파일을 열어 화면을 떠나지 않게 막는다. */
function useBlockOuterFileDrop() {
	useEffect(() => {
		const block = (event: DragEvent) => {
			if (!event.dataTransfer?.types.includes("Files")) return;
			if (event.target instanceof Element && event.target.closest(".ProseMirror")) return;
			event.preventDefault();
		};
		window.addEventListener("dragover", block);
		window.addEventListener("drop", block);
		return () => {
			window.removeEventListener("dragover", block);
			window.removeEventListener("drop", block);
		};
	}, []);
}

/** 이 조각을 떠나도 되는지. 보내는 중인 저장이 있으면 그 결과를 보고, 그래도 남은 변경이 있을 때만 묻는다. */
function useAskLeave(session: ItemSession | undefined, state: ItemState | undefined) {
	const { confirmDiscard } = useUnsavedGuard(state !== undefined && state.draft !== state.saved);
	return useCallback(async () => {
		if (!session) return true;
		session.pause();
		await session.settle();
		const { draft, saved } = session.getState();
		const left = draft === saved || (await confirmDiscard());
		if (left) session.discard();
		else session.resume();
		return left;
	}, [confirmDiscard, session]);
}

/** 한 번에 하나만 묻고, 떠나도 되면 `go`를 한다. */
function useLeaving(askLeave: () => Promise<boolean>) {
	const leaving = useRef(false);
	return async (go: () => void) => {
		if (leaving.current) return;
		leaving.current = true;
		if (await askLeave()) go();
		leaving.current = false;
	};
}

/** 저장 · 보관 · 담기가 되지 않은 까닭. 본문을 내려도 보이게 본문 구역 위에 고정한다. */
function Problem({ message, onReload }: { message: string; onReload?: () => void }) {
	const { m } = useInboxUi();
	return (
		<Banner tone="error">
			<span className="flex items-center justify-between gap-2">
				<span>{message}</span>
				{onReload ? (
					<Button size="xs" onClick={onReload}>
						{m.reload}
					</Button>
				) : null}
			</span>
		</Banner>
	);
}

/** 조각 하나를 읽고 고치는 창: 왼쪽은 모은 것, 오른쪽은 정리하는 것. 창을 연 채 목록의 앞뒤 조각으로 넘긴다. */
export function DetailDialog({ id, ids, onClosed, onMoved, onMutated, onSaved, leave }: DetailDialogProps) {
	useBlockOuterFileDrop();
	const { api, m } = useInboxUi();
	const query = useQuery(itemOptions(api, id));
	const item = query.data;
	const { opened, session, state, revision, reset } = useItemSession(id, item, onSaved);
	const { asking, setAsking, busy, error, conflicted, ...actions } = useItemActions(id, session, () => {
		onMutated?.(id);
		onClosed();
	});
	const tray = useDraftTray();
	/** 바구니가 차서 담지 못한 조각. */
	const [leftOut, setLeftOut] = useState<string>();
	const askLeave = useAskLeave(session, state);
	const leaveTo = useLeaving(askLeave);
	useEffect(() => {
		leave.current = askLeave;
		return () => {
			leave.current = async () => true;
		};
	}, [leave, askLeave]);

	const place = neighborsOf(ids, id);
	const move = (target: string | undefined) => {
		if (target !== undefined && !busy) void leaveTo(() => onMoved(target));
	};
	useArrowSteps((step) => move(step < 0 ? place?.previous : place?.next));
	const reload = async () => {
		const result = await query.refetch();
		if (result.isError || !result.data) return;
		actions.clearError();
		reset(result.data);
	};

	const editing = item && opened && session && state ? { item, opened, session, state } : undefined;
	const failure = state?.failure;
	const problem = failure ? (failure === "conflict" ? m.conflict : m.saveError) : error;
	const message = problem ?? (leftOut === id ? m.trayLimit : undefined);
	return (
		<Dialog
			open
			title={item ? nameOf(item, m) : m.detail}
			closeLabel={m.close}
			contentKey={`${id}:${revision}`}
			onOpenChange={() => {
				if (!busy) void leaveTo(onClosed);
			}}
			notice={
				message ? (
					<Problem
						message={message}
						onReload={failure === "conflict" || (!failure && conflicted) ? () => void reload() : undefined}
					/>
				) : undefined
			}
			side={{
				label: m.itemInfo,
				start: editing ? (
					<TrayToggle
						kept={tray.has(id)}
						disabled={busy}
						onToggle={() => setLeftOut(tray.toggle(editing.item) ? undefined : id)}
					/>
				) : undefined,
				tools: editing ? (
					<SideTools
						item={editing.item}
						disabled={busy}
						onTogglePin={() => void actions.togglePin(editing.item.pinned_at !== null)}
						onToggleStatus={() => void actions.toggleStatus(editing.item.status)}
						onRemove={() => setAsking(true)}
					/>
				) : undefined,
				footer: place ? <StepBar place={place} disabled={busy} onMove={move} /> : undefined,
				children: editing ? (
					<SideDetails
						{...editing}
						busy={busy}
						onOpenEntry={(path) => {
							if (!busy) void leaveTo(() => api.navigate(path));
						}}
					/>
				) : undefined,
			}}
		>
			{editing ? (
				<DetailContent {...editing} busy={busy} />
			) : query.isError ? (
				<LoadFailure error={query.error} onRetry={() => void query.refetch()} />
			) : (
				<ContentSkeleton />
			)}
			<ConfirmDialog
				danger
				open={asking}
				onOpenChange={() => setAsking(false)}
				pending={busy}
				title={m.removeTitle}
				description={m.removeDescription}
				confirmLabel={m.remove}
				cancelLabel={m.cancel}
				onConfirm={() => void actions.remove()}
			/>
		</Dialog>
	);
}
