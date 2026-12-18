import { Button, ConfirmDialog, EditorTopbar, EmptyState, MontiMotion, StatusBar, Toast } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Collection, Entry } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ConflictState } from "../model/editor-session.ts";
import { BodyEditor } from "./body-editor.tsx";
import { ConflictDialog } from "./conflict-dialog.tsx";
import type { EditorToast } from "./notice-text.ts";
import { EntryMetadataForm } from "./settings-panel.tsx";

export interface PublishedEntryViewProps {
	collection: Collection;
	hasBody: boolean;
	titleKey: string;
	publishedEntry: Entry | undefined;
	isLoading: boolean;
	isError: boolean;
	relationsByCollection: Record<string, readonly Entry[]>;
	onRetry: () => void;
}

/** 발행본 읽기 전용 화면(로딩·오류·본문 읽기·`body: false` 읽기 전용 폼). */
export function PublishedEntryView({
	collection,
	hasBody,
	titleKey,
	publishedEntry,
	isLoading,
	isError,
	relationsByCollection,
	onRetry,
}: PublishedEntryViewProps) {
	const m = useMessages();
	return (
		<div className="flex justify-center px-20 py-12">
			<div className="flex w-full max-w-2xl flex-col gap-5">
				{isError ? (
					<div className="flex flex-col items-center gap-3 py-12">
						<p className="m-0 text-ink-soft text-type-body">{m.editor.loadErrorTitle}</p>
						<Button variant="primary" size="md" onClick={onRetry}>
							{m.list.retry}
						</Button>
					</div>
				) : isLoading || !publishedEntry ? (
					<output className="py-12 text-center text-ink-soft text-type-body">{m.list.loading}</output>
				) : hasBody ? (
					<>
						<h1 className="m-0 break-keep text-ink text-type-prose-h1">
							{String(publishedEntry.fields[titleKey] ?? "") || m.list.untitled}
						</h1>
						{publishedEntry.body ? (
							<BodyEditor
								// 본문 편집기는 처음 받은 문서만 그린다. 보는 동안 다른 곳(Monti · 다른 탭)에서 다시 발행해 발행본이 바뀌면 새로 연다.
								// 발행본은 발행할 때의 작업본 `updated_at`을 물려받으므로(core `publishEntry`), 내용이 바뀐 발행이면 이 값도 바뀐다.
								key={publishedEntry.updated_at.getTime()}
								doc={publishedEntry.body}
								readOnly
							/>
						) : null}
					</>
				) : (
					<EntryMetadataForm
						collection={collection}
						slug={publishedEntry.slug}
						fields={publishedEntry.fields}
						titleKey={titleKey}
						missingKeys={[]}
						relationsByCollection={relationsByCollection}
						disabled
						onSlugChange={() => undefined}
						onFieldChange={() => undefined}
					/>
				)}
			</div>
		</div>
	);
}

/** 로딩 · 없는 글 · 조회 실패 화면. */
export function EditorFallbackState({
	kind,
	aiLauncher,
	onBack,
	onRetry,
}: {
	kind: "loading" | "notFound" | "error";
	aiLauncher?: ReactNode;
	onBack: () => void;
	onRetry: () => void;
}) {
	const m = useMessages();
	return (
		<div className={`flex h-full min-h-0 flex-1 flex-col bg-frame px-2 pt-2 ${aiLauncher ? "pb-0" : "pb-2"}`}>
			<div data-monti-surface="block" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-block bg-block">
				<EditorTopbar onBack={onBack} backLabel={m.editor.back} />
				{kind === "loading" ? (
					<output className="flex flex-1 items-center justify-center text-ink-soft text-type-body">
						{m.list.loading}
					</output>
				) : (
					<div className="flex flex-1 items-center justify-center p-8">
						<EmptyState
							illustration={<MontiMotion state={kind === "notFound" ? "dizzy" : "problem"} size="xl" />}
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
			{aiLauncher ? <StatusBar assistant={aiLauncher} /> : null}
		</div>
	);
}

export interface EditorDialogsProps {
	collection: Collection | undefined;
	conflict: ConflictState | null;
	isSaving: boolean;
	actionPending: boolean;
	leaveOpen: boolean;
	leaveNote: string;
	unpublishOpen: boolean;
	revertOpen: boolean;
	trashOpen: boolean;
	onConflictOpenChange: (open: boolean) => void;
	onLoadLatest: () => void;
	onKeepMine: () => void;
	onLeaveOpenChange: (open: boolean) => void;
	onConfirmLeave: () => void;
	onUnpublishOpenChange: (open: boolean) => void;
	onConfirmUnpublish: () => void;
	onRevertOpenChange: (open: boolean) => void;
	onConfirmRevert: () => void;
	onTrashOpenChange: (open: boolean) => void;
	onConfirmTrash: () => void;
}

/** 충돌 비교 · 이탈 확인 · 발행본 되돌리기 · 휴지통 확인 대화창 묶음. */
export function EditorDialogs({
	collection,
	conflict,
	isSaving,
	actionPending,
	leaveOpen,
	leaveNote,
	unpublishOpen,
	revertOpen,
	trashOpen,
	onConflictOpenChange,
	onLoadLatest,
	onKeepMine,
	onLeaveOpenChange,
	onConfirmLeave,
	onUnpublishOpenChange,
	onConfirmUnpublish,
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
				description={leaveNote}
				confirmLabel={m.editor.leaveConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmLeave}
			/>

			<ConfirmDialog
				open={unpublishOpen}
				onOpenChange={(open) => {
					if (!actionPending) onUnpublishOpenChange(open);
				}}
				title={m.editor.more.unpublishTitle}
				description={m.editor.more.unpublishNote}
				confirmLabel={m.editor.more.unpublish}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmUnpublish}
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
				description={m.list.trashPublishedNote}
				confirmLabel={m.editor.more.toTrash}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmTrash}
			/>
		</>
	);
}

/** 편집기의 토스트. 글을 바꿔도 남도록 편집기 바깥 화면이 그린다. */
export function EditorToastView({ toast }: { toast: EditorToast | null }) {
	if (!toast) return null;
	return (
		<div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center">
			<div className="pointer-events-auto">
				<Toast key={toast.id}>{toast.message}</Toast>
			</div>
		</div>
	);
}
