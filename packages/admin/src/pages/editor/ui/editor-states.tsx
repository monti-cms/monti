import { Button, ConfirmDialog, EditorTopbar, EmptyState, MontiActor, Toast } from "@monti-cms/ui";
import type { Collection } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ConflictDialog } from "./conflict-dialog.tsx";
import type { ConflictState, EditorToast } from "./use-editor-save.ts";

/** 로딩 · 없는 글 · 조회 실패 화면. */
export function EditorFallbackState({
	kind,
	onBack,
	onRetry,
}: {
	kind: "loading" | "notFound" | "error";
	onBack: () => void;
	onRetry: () => void;
}) {
	const m = useMessages();
	return (
		<div className="flex h-full flex-col bg-surface-0 p-2">
			<div className="flex flex-1 flex-col overflow-hidden rounded-3xl border border-border bg-surface-1 shadow-card">
				<EditorTopbar
					onBack={onBack}
					backLabel={m.editor.back}
					title={kind === "loading" ? m.list.loading : undefined}
				/>
				{kind === "loading" ? (
					<output className="flex flex-1 items-center justify-center text-muted text-type-body">
						{m.list.loading}
					</output>
				) : (
					<div className="flex flex-1 items-center justify-center p-8">
						<EmptyState
							illustration={<MontiActor pose="melted" size="xl" />}
							ground={false}
							title={kind === "notFound" ? m.editor.notFoundTitle : m.editor.loadErrorTitle}
							description={kind === "notFound" ? m.editor.notFoundDescription : undefined}
							action={
								kind === "notFound" ? (
									<Button variant="primary" size="md" onClick={onBack}>
										{m.editor.back}
									</Button>
								) : (
									<Button variant="primary" size="md" onClick={onRetry}>
										{m.list.retry}
									</Button>
								)
							}
						/>
					</div>
				)}
			</div>
		</div>
	);
}

export interface EditorDialogsProps {
	collection: Collection | undefined;
	conflict: ConflictState | null;
	isSaving: boolean;
	actionPending: boolean;
	leaveOpen: boolean;
	revertOpen: boolean;
	trashOpen: boolean;
	toast: EditorToast | null;
	onConflictOpenChange: (open: boolean) => void;
	onLoadLatest: () => void;
	onKeepMine: () => void;
	onLeaveOpenChange: (open: boolean) => void;
	onConfirmLeave: () => void;
	onRevertOpenChange: (open: boolean) => void;
	onConfirmRevert: () => void;
	onTrashOpenChange: (open: boolean) => void;
	onConfirmTrash: () => void;
}

/** 충돌 비교 · 이탈 확인 · 발행본 되돌리기 · 휴지통 확인 대화창과 토스트 묶음. */
export function EditorDialogs({
	collection,
	conflict,
	isSaving,
	actionPending,
	leaveOpen,
	revertOpen,
	trashOpen,
	toast,
	onConflictOpenChange,
	onLoadLatest,
	onKeepMine,
	onLeaveOpenChange,
	onConfirmLeave,
	onRevertOpenChange,
	onConfirmRevert,
	onTrashOpenChange,
	onConfirmTrash,
}: EditorDialogsProps) {
	const m = useMessages();
	return (
		<>
			<ConflictDialog
				open={conflict !== null}
				diff={conflict?.diff ?? null}
				collection={collection}
				pending={isSaving}
				onLoadLatest={onLoadLatest}
				onKeepMine={onKeepMine}
				onOpenChange={onConflictOpenChange}
			/>

			<ConfirmDialog
				open={leaveOpen}
				onOpenChange={onLeaveOpenChange}
				title={m.editor.leaveTitle}
				description={m.editor.leaveNote}
				confirmLabel={m.editor.leaveConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmLeave}
			/>

			<ConfirmDialog
				open={revertOpen}
				onOpenChange={(open) => {
					if (!actionPending) onRevertOpenChange(open);
				}}
				title={m.editor.revertPublishedTitle}
				description={m.editor.revertPublishedNote}
				confirmLabel={m.editor.revertPublished}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmRevert}
			/>

			<ConfirmDialog
				open={trashOpen}
				onOpenChange={(open) => {
					if (!actionPending) onTrashOpenChange(open);
				}}
				title={m.editor.more.trashTitle}
				description={m.editor.more.trashNote}
				confirmLabel={m.editor.more.toTrash}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmTrash}
			/>

			{toast ? (
				<div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center">
					<div className="pointer-events-auto">
						<Toast key={toast.id}>{toast.message}</Toast>
					</div>
				</div>
			) : null}
		</>
	);
}
