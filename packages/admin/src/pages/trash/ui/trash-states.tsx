import {
	Banner,
	BulkActionBar,
	Button,
	ConfirmDialog,
	Divider,
	EmptyState,
	Icon,
	MontiMotion,
	PageCanvas,
} from "@monti-cms/ui";
import { RotateCcw, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import type { TrashConfirmState } from "./use-trash-actions.ts";

/** 휴지통 초기 로딩 상태. */
export function TrashLoadingState() {
	const m = useMessages();
	return (
		<output
			data-slot="trash-loading"
			className="flex animate-delayed-reveal items-center justify-center py-20 text-ink-soft text-type-menu"
		>
			{m.list.loading}
		</output>
	);
}

/** 휴지통 조회 실패 오류 띠와 다시 시도 버튼. */
export function TrashLoadError({ onRetry }: { onRetry: () => void }) {
	const m = useMessages();
	return (
		<div className="py-6">
			<Banner tone="error">
				<div className="flex items-center justify-between gap-3">
					<span>{m.trash.loadErrorTitle}</span>
					<Button variant="secondary" size="sm" onClick={onRetry}>
						{m.list.retry}
					</Button>
				</div>
			</Banner>
		</div>
	);
}

/** 휴지통이 완전히 비었을 때의 안내. */
export function TrashEmptyState() {
	const m = useMessages();
	return (
		<PageCanvas>
			<div data-slot="trash-empty-canvas" className="flex min-h-60 flex-1 items-center justify-center py-20">
				<EmptyState
					illustration={<MontiMotion state="empty" size="xl" />}
					title={m.trash.blank.title}
					description={m.trash.blank.description}
				/>
			</div>
		</PageCanvas>
	);
}

/** 검색이나 종류 필터에 맞는 항목이 없을 때의 안내. */
export function TrashNoMatchState({ onClear }: { onClear: () => void }) {
	const m = useMessages();
	return (
		<EmptyState
			illustration={<MontiMotion state="search" size="xl" />}
			title={m.trash.noMatch.title}
			description={m.trash.noMatch.description}
			action={
				<Button variant="secondary" onClick={onClear}>
					{m.trash.noMatch.clear}
				</Button>
			}
		/>
	);
}

/** 하단 중앙 플로팅 일괄 작업 막대(`복원` · `영구 삭제`). */
export function TrashBulkBar({
	count,
	pending,
	onClear,
	onBulkRestore,
	onBulkDelete,
}: {
	count: number;
	pending: boolean;
	onClear: () => void;
	onBulkRestore: () => void;
	onBulkDelete: () => void;
}) {
	const m = useMessages();
	const { bulk } = m.list;
	return (
		<BulkActionBar
			count={count}
			label={bulk.toolbarLabel}
			selectedLabel={bulk.selectedCount(count)}
			clearLabel={bulk.clear}
			onClear={onClear}
		>
			<Button variant="quiet" size="md" disabled={pending} onClick={onBulkRestore}>
				<Icon icon={RotateCcw} size="sm" />
				{m.trash.restore}
			</Button>
			<Divider orientation="vertical" />
			<Button variant="danger" size="md" disabled={pending} onClick={onBulkDelete}>
				<Icon icon={Trash2} size="sm" />
				{m.trash.remove}
			</Button>
		</BulkActionBar>
	);
}

function confirmCopy({ trash }: Messages, state: TrashConfirmState | null, totalCount: number, hasAnyFolder: boolean) {
	if (!state) return { title: "", description: "", confirmLabel: trash.remove };
	if (state.kind === "single") {
		const itemName = state.item.name?.trim() || trash.untitled;
		return {
			title: trash.removeSingleTitle(itemName),
			description: state.item.kind === "folder" ? trash.removeFolderNote : trash.removeNote,
			confirmLabel: trash.remove,
		};
	}
	if (state.kind === "bulk") {
		const hasFolder = state.items.some((item) => item.kind === "folder");
		return {
			title: trash.removeTitle(state.items.length),
			description: hasFolder ? trash.removeFolderNote : trash.removeNote,
			confirmLabel: trash.remove,
		};
	}
	return {
		title: trash.emptyTitle,
		description: hasAnyFolder ? trash.emptyFolderNote(totalCount) : trash.emptyNote(totalCount),
		confirmLabel: trash.empty,
	};
}

/** 영구 삭제 · 휴지통 비우기 확인 대화창. 열려 있는 동안 최신 문구를 계산하고, 닫히는 애니메이션 동안은 직전 문구를 고정한다. */
export function TrashConfirmDialog({
	state,
	totalCount,
	hasAnyFolder,
	onClose,
	onConfirm,
}: {
	state: TrashConfirmState | null;
	totalCount: number;
	hasAnyFolder: boolean;
	onClose: () => void;
	onConfirm: () => void;
}) {
	const m = useMessages();
	const lastCopyRef = useRef(confirmCopy(m, state, totalCount, hasAnyFolder));
	if (state !== null) lastCopyRef.current = confirmCopy(m, state, totalCount, hasAnyFolder);
	const copy = lastCopyRef.current;
	return (
		<ConfirmDialog
			open={state !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={copy.title}
			description={copy.description}
			cancelLabel={m.cancel}
			confirmLabel={copy.confirmLabel}
			danger
			onConfirm={onConfirm}
		/>
	);
}
