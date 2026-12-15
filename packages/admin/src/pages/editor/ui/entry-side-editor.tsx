import { Button, FloatingPanel, Icon, StatusDot } from "@monti-cms/ui";
import { Check } from "lucide-react";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import type { UploadTransport } from "../../../entities/media/api/upload.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { EditorDialogs } from "./editor-states.tsx";
import { PublishSplitControl } from "./editor-topbar-controls.tsx";
import { EntryMetadataForm } from "./settings-panel.tsx";
import { useEditorController } from "./use-editor-controller.ts";

export interface EntrySideEditorProps {
	collection: string;
	id: string;
	locale?: string;
	folder?: string;
	autosaveDelayMs?: number;
	/** 파일 바이트를 보내는 전송기. 없으면 받은 업로드 주소로 바로 올린다. */
	uploadTransport?: UploadTransport;
	onClose: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	onDirtyChange?: (dirty: boolean) => void;
	onAllowNavigation?: () => void;
}

/** `body: false` 컬렉션(`tags` 등)을 목록 화면 오른쪽 상세 패널(`FloatingPanel`)에서 바로 편집한다. */
export function EntrySideEditor({ uploadTransport, ...props }: EntrySideEditorProps) {
	return (
		<MediaWorkspace uploadTransport={uploadTransport}>
			<SideEditor {...props} />
		</MediaWorkspace>
	);
}

function SideEditor({
	collection: collectionKey,
	id,
	locale,
	folder,
	autosaveDelayMs = 1200,
	onClose,
	onOpenEntry,
	onDirtyChange,
	onAllowNavigation,
}: Omit<EntrySideEditorProps, "uploadTransport">) {
	const m = useMessages();
	const ctrl = useEditorController({
		collectionKey,
		id,
		locale,
		folder,
		autosaveDelayMs,
		onBack: onClose,
		onOpenEntry,
		onOpenSettings: () => undefined,
		onDirtyChange,
		onAllowNavigation,
	});
	const { data, save, actions, setVersion, isPublishedView, readyForCurrent } = ctrl;

	if (!readyForCurrent || !data.collection || !save.draft || !save.savedEntry) {
		return (
			<FloatingPanel
				width="md"
				title={data.collection?.label ?? m.list.loading}
				closeLabel={m.editor.panel.closeDetail}
				onClose={onClose}
			>
				{data.isNotFound ? (
					<p className="m-0 py-8 text-center text-ink-soft text-type-body">{m.editor.notFoundTitle}</p>
				) : data.isError ? (
					<div className="flex flex-col items-center gap-3 py-8">
						<p className="m-0 text-ink-soft text-type-body">{m.editor.loadErrorTitle}</p>
						<Button variant="secondary" size="sm" onClick={data.retryLoad}>
							{m.list.retry}
						</Button>
					</div>
				) : (
					<output className="block py-8 text-center text-ink-soft text-type-body">{m.list.loading}</output>
				)}
			</FloatingPanel>
		);
	}

	const currentTitle = String(save.draft.fields[data.titleKey] ?? "") || m.list.untitled;
	const isPersisted = save.savedEntry.id !== NEW_ENTRY;
	const saveLabel =
		save.saveStatus === "saving"
			? m.editor.saving
			: save.saveStatus === "unsaved"
				? m.editor.unsavedShort
				: isPersisted
					? m.editor.savedShort
					: null;
	const formSource = isPublishedView && data.publishedEntry ? data.publishedEntry : save.draft;
	const publishedAt = data.publishedEntry?.published_at ?? save.savedEntry.published_at;

	return (
		<>
			<FloatingPanel
				width="md"
				title={currentTitle}
				closeLabel={m.editor.panel.closeDetail}
				onClose={ctrl.requestBack}
				headerActions={
					isPublishedView ? (
						<span className="pe-1 text-ink-soft text-type-caption tabular-nums">
							{publishedAt ? m.editor.publishedAtMeta(m.format.date(publishedAt)) : m.editor.version.published}
						</span>
					) : (
						<StatusDot status={actions.status} label={m.list.statusLabels[actions.status]} />
					)
				}
				footer={
					isPublishedView ? (
						<div className="flex items-center justify-between gap-2">
							<Button variant="quiet" size="md" onClick={() => setVersion("draft")}>
								{m.editor.backToDraft}
							</Button>
							<Button
								variant="secondary"
								size="md"
								disabled={actions.actionPending}
								onClick={() => actions.setRevertConfirmOpen(true)}
							>
								{m.editor.revertToThis}
							</Button>
						</div>
					) : (
						<div className="flex items-center justify-between gap-2">
							<output className="inline-flex items-center gap-1 text-ink-soft text-type-label">
								{save.saveStatus === "saved" && isPersisted ? <Icon icon={Check} size="sm" /> : null}
								{saveLabel}
							</output>
							<div className="flex items-center gap-1.5">
								<Button
									variant="secondary"
									size="md"
									disabled={!save.dirty || actions.actionPending}
									onClick={() => void save.saveNow()}
								>
									{m.editor.save}
								</Button>
								<PublishSplitControl
									status={actions.status}
									hasPublished={actions.hasPublished}
									isPersisted={isPersisted}
									actionPending={actions.actionPending}
									onViewPublished={() => setVersion("published")}
									onPublish={() => void actions.publish()}
									onUnpublish={() => actions.setUnpublishConfirmOpen(true)}
									onRequestRevert={() => actions.setRevertConfirmOpen(true)}
									onDuplicate={() => void actions.duplicate()}
									onRequestTrash={actions.requestTrash}
								/>
							</div>
						</div>
					)
				}
			>
				{isPublishedView && data.isPublishedError ? (
					<div className="flex flex-col items-center gap-3 py-8">
						<p className="m-0 text-ink-soft text-type-body">{m.editor.loadErrorTitle}</p>
						<Button variant="secondary" size="sm" onClick={data.retryPublished}>
							{m.list.retry}
						</Button>
					</div>
				) : isPublishedView && !data.publishedEntry ? (
					<output className="block py-8 text-center text-ink-soft text-type-body">{m.list.loading}</output>
				) : (
					<EntryMetadataForm
						collection={data.collection}
						slug={formSource.slug}
						fields={formSource.fields}
						{...ctrl.formProps}
					/>
				)}
			</FloatingPanel>

			<EditorDialogs {...ctrl.dialogProps} />
		</>
	);
}
