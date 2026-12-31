import {
	Button,
	ConfirmDialog,
	DocumentCanvas,
	EditorShell,
	EditorTopbar,
	EmptyState,
	MontiMotion,
	StatusLine,
	Toast,
} from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Collection, Entry, PublicationState } from "../../../data/types.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ConflictState } from "../model/editor-session.ts";
import { TITLE_ALIGN_KEY } from "../model/row-align.ts";
import { BodyEditor, type BodyEditorProps } from "./body-editor.tsx";
import { ConflictDialog } from "./conflict-dialog.tsx";
import type { EditorToast } from "./notice-text.ts";

/** 도화지 제목 바로 위의 조용한 메타 줄(발행 상태 · 발행 시각). */
export function EntryStatusMeta({
	status,
	publishedAt,
	isPublishedView,
}: {
	status: PublicationState;
	publishedAt: string | null;
	isPublishedView: boolean;
}) {
	const m = useMessages();
	const copy = usePublishCopy();
	if (isPublishedView) {
		return (
			<StatusLine
				status="published"
				label={
					<span className="tabular-nums">
						{publishedAt ? copy.publishedAt(m.format.date(publishedAt)) : copy.publishedVersion}
					</span>
				}
			/>
		);
	}
	const dateText =
		publishedAt === null
			? null
			: status === "published"
				? m.format.date(publishedAt)
				: status === "changed"
					? copy.publishedAt(m.format.date(publishedAt))
					: null;
	return (
		<>
			<StatusLine status={status} label={copy.statusLabels[status]} />
			{dateText ? (
				<>
					<span aria-hidden="true">·</span>
					<span className="tabular-nums">{dateText}</span>
				</>
			) : null}
		</>
	);
}

export interface PublishedEntryViewProps extends Pick<BodyEditorProps, "blockLinks"> {
	titleKey: string;
	meta?: ReactNode;
	publishedEntry: Entry | undefined;
	isLoading: boolean;
	isError: boolean;
	onRetry: () => void;
}

/** 발행본 읽기 전용 화면(로딩·오류·본문 읽기). 본문은 편집기와 같은 도화지(`DocumentCanvas`)에 선다. */
export function PublishedEntryView({
	titleKey,
	meta,
	publishedEntry,
	blockLinks,
	isLoading,
	isError,
	onRetry,
}: PublishedEntryViewProps) {
	const m = useMessages();
	if (isError) {
		return (
			<div className="flex flex-col items-center gap-3 py-16">
				<p className="m-0 text-ink-soft text-type-body">{m.editor.loadErrorTitle}</p>
				<Button variant="primary" size="md" onClick={onRetry}>
					{m.list.retry}
				</Button>
			</div>
		);
	}
	if (isLoading || !publishedEntry) {
		return <output className="py-16 text-center text-ink-soft text-type-body">{m.list.loading}</output>;
	}
	return (
		<DocumentCanvas
			meta={meta}
			title={
				<h1 data-align-key={TITLE_ALIGN_KEY} className="m-0 break-keep text-ink text-type-prose-h1">
					{String(publishedEntry.fields[titleKey] ?? "") || m.list.untitled}
				</h1>
			}
		>
			{publishedEntry.body ? (
				<BodyEditor
					// 본문 편집기는 처음 받은 문서만 그린다. 보는 동안 다른 곳(Monti · 다른 탭)에서 다시 발행해 발행본이 바뀌면 새로 연다.
					// 발행본은 발행할 때의 작업본 `updated_at`을 물려받으므로(core `publishEntry`), 내용이 바뀐 발행이면 이 값도 바뀐다.
					key={publishedEntry.updated_at}
					doc={publishedEntry.body}
					blockLinks={blockLinks}
					readOnly
				/>
			) : null}
		</DocumentCanvas>
	);
}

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
		<EditorShell flushBottom>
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
		</EditorShell>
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
	const copy = usePublishCopy();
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
				title={copy.unpublishTitle}
				description={copy.unpublishNote}
				confirmLabel={copy.unpublish}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmUnpublish}
			/>

			<ConfirmDialog
				open={revertOpen}
				onOpenChange={(open) => {
					if (!actionPending) onRevertOpenChange(open);
				}}
				title={copy.revertTitle}
				description={copy.revertNote}
				confirmLabel={copy.revert}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmRevert}
			/>

			<ConfirmDialog
				open={trashOpen}
				onOpenChange={(open) => {
					if (!actionPending) onTrashOpenChange(open);
				}}
				title={copy.trashTitle}
				description={copy.trashPublishedNote}
				confirmLabel={m.editor.toTrash}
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
