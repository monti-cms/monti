import { Button, FloatingPanel, Icon, StatusDot } from "@monti-cms/ui";
import { Check } from "lucide-react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { PublishCopyScope, usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isDirty, saveStatus } from "../model/editor-session.ts";
import { EditorDialogs, EditorToastView } from "./editor-states.tsx";
import { PublishSplitControl } from "./editor-topbar-controls.tsx";
import { fieldSourceNote } from "./field-source-note.tsx";
import type { LeaveGuard } from "./leave-guard.ts";
import { SideLocaleMenuItems } from "./locale-switcher.tsx";
import { type EditorToast, useEditorToast } from "./notice-text.ts";
import { EntryMetadataForm } from "./settings-panel.tsx";
import { SideSaveButton, useReturnToOpener, useStayInPanel } from "./side-panel-focus.tsx";
import { SourceLoadError } from "./source-content.tsx";
import { TranslationDialogs } from "./translation-dialogs.tsx";
import { UntranslatedSidePanel } from "./untranslated-entry.tsx";
import { useEditorController } from "./use-editor-controller.ts";
import { useSessionKey } from "./use-editor-session.ts";
import { useEditorTranslation } from "./use-editor-translation.ts";

export interface EntrySideEditorProps {
	collection: string;
	id: string;
	locale?: string;
	folder?: string;
	autosaveDelayMs?: number;
	onClose: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	/** 라우터가 이동하기 전에 이 편집기에 나가도 되는지 묻게 등록하는 곳. */
	leaveGuard?: LeaveGuard;
}

/** `body: false` 컬렉션(`tags` 등)을 목록 화면 오른쪽 상세 패널(`FloatingPanel`)에서 바로 편집한다. */
export function EntrySideEditor(props: EntrySideEditorProps) {
	const { toast, pushToast } = useEditorToast();
	const { key, adopt } = useSessionKey({
		collection: props.collection,
		id: props.id,
		locale: props.locale,
		folder: props.folder,
	});
	return (
		<MediaWorkspace>
			<PublishCopyScope collection={props.collection}>
				<SideEditor key={key} {...props} adopt={adopt} pushToast={pushToast} />
			</PublishCopyScope>
			<EditorToastView toast={toast} />
		</MediaWorkspace>
	);
}

interface SideEditorProps extends EntrySideEditorProps {
	adopt: (entry: Entry) => void;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
}

/** 글 하나를 여는 안쪽. 세션 키가 바뀌면 새로 마운트된다. */
function SideEditor({
	collection: collectionKey,
	id,
	locale,
	folder,
	autosaveDelayMs = 1200,
	onClose,
	onOpenEntry,
	leaveGuard,
	adopt,
	pushToast,
}: SideEditorProps) {
	const m = useMessages();
	const copy = usePublishCopy();
	useReturnToOpener({ collection: collectionKey, id });
	const ctrl = useEditorController({
		collectionKey,
		id,
		locale,
		folder,
		autosaveDelayMs,
		onBack: onClose,
		onOpenEntry,
		onOpenSettings: () => undefined,
		leaveGuard,
		adopt,
		pushToast,
	});
	const stay = useStayInPanel(ctrl.dialogProps);
	const translation = useEditorTranslation({ ctrl, openSettings: () => undefined, onOpenEntry, pushToast });
	const { data, session, state, setVersion, isPublishedView } = ctrl;

	if (!session || !state || !data.collection) {
		if (data.untranslatedSource && data.collection && locale !== undefined) {
			return (
				<UntranslatedSidePanel
					schema={data.schema}
					source={data.untranslatedSource}
					collection={data.collection}
					relationsByCollection={data.relationsByCollection}
					locale={locale}
					siteLocales={data.schema?.locales ?? []}
					titleKey={data.titleKey}
					onBack={onClose}
					onOpenEntry={onOpenEntry}
					pushToast={pushToast}
				/>
			);
		}
		return (
			<FloatingPanel
				takesFocus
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

	// 원문은 번역 작업본을 고칠 때만 자리 표시로 비친다. 공개본 보기와 원문 글에는 없다.
	const sourceFields = translation.isTranslation && !isPublishedView ? translation.source?.fields : undefined;
	const currentTitle =
		String(state.draft.fields[data.titleKey] ?? "") || String(sourceFields?.[data.titleKey] ?? "") || m.list.untitled;
	const isPersisted = state.entry.id !== NEW_ENTRY;
	const status = saveStatus(state);
	const saveLabel =
		status === "saving"
			? m.editor.saving
			: status === "refresh"
				? m.editor.reloadRequired
				: status === "unsaved"
					? m.editor.unsavedShort
					: isPersisted
						? m.editor.savedShort
						: null;
	const formSource = isPublishedView && data.publishedEntry ? data.publishedEntry : state.draft;
	const publishedAt = data.publishedEntry?.published_at ?? state.entry.published_at;

	return (
		<>
			<FloatingPanel
				takesFocus
				width="md"
				title={currentTitle}
				closeLabel={m.editor.panel.closeDetail}
				onClose={ctrl.requestBack}
				headerActions={
					<div ref={stay.ref} className="flex items-center gap-1.5">
						{isPublishedView ? (
							<span className="pe-1 text-ink-soft text-type-caption tabular-nums">
								{publishedAt ? copy.publishedAt(m.format.date(publishedAt)) : copy.publishedVersion}
							</span>
						) : (
							<StatusDot status={ctrl.publishProps.status} label={copy.statusLabels[ctrl.publishProps.status]} />
						)}
					</div>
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
								disabled={ctrl.publishProps.actionPending}
								onClick={ctrl.publishProps.onRequestRevert}
							>
								{m.editor.revertToThis}
							</Button>
						</div>
					) : (
						<div className="flex items-center justify-between gap-2">
							<output className="inline-flex items-center gap-1 text-ink-soft text-type-label">
								{status === "saved" && isPersisted ? <Icon icon={Check} size="sm" /> : null}
								{status === "refresh" ? (
									<>
										<span aria-hidden="true">{m.editor.reloadShort}</span>
										<span className="sr-only">{saveLabel}</span>
									</>
								) : (
									saveLabel
								)}
							</output>
							<div className="flex items-center gap-1.5">
								{/* 저장할 것이 없으면 왼쪽의 `저장됨`이 이미 말하므로 단추를 두지 않는다. 저장에 실패하면 고친 것이 남아 다시 선다. */}
								{status === "saved" ? null : (
									<SideSaveButton
										disabled={(!isDirty(state) && status !== "refresh") || ctrl.publishProps.actionPending}
										onClick={() => void session.save()}
									>
										{status === "refresh"
											? isDirty(state)
												? m.editor.reloadAndSave
												: m.editor.reloadDraft
											: m.editor.save}
									</SideSaveButton>
								)}
								<PublishSplitControl
									isPersisted={isPersisted}
									dirty={isDirty(state)}
									onViewPublished={() => setVersion("published")}
									extraItems={translation.entry ? <SideLocaleMenuItems translation={translation} /> : undefined}
									{...ctrl.publishProps}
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
					<div className="flex flex-col gap-4">
						{translation.failed && !isPublishedView ? <SourceLoadError onRetry={translation.retry} /> : null}
						<EntryMetadataForm
							collection={data.collection}
							slug={formSource.slug}
							fields={formSource.fields}
							renderSource={(key, label) => fieldSourceNote(translation, key, label)}
							sourceValues={sourceFields}
							{...ctrl.formProps}
						/>
					</div>
				)}
			</FloatingPanel>

			<EditorDialogs {...ctrl.dialogProps} onLeaveOpenChange={stay.onLeaveOpenChange} />
			<TranslationDialogs translation={translation} />
		</>
	);
}
