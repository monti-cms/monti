import { Button, FloatingPanel, Icon, StatusDot } from "@monti-cms/ui";
import { Check } from "lucide-react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isDirty, saveStatus } from "../model/editor-session.ts";
import { EditorDialogs, EditorToastView } from "./editor-states.tsx";
import { PublishSplitControl } from "./editor-topbar-controls.tsx";
import { FieldSourceNote } from "./field-source-note.tsx";
import type { LeaveGuard } from "./leave-guard.ts";
import { EditorLocaleMenu } from "./locale-switcher.tsx";
import { type EditorToast, useEditorToast } from "./notice-text.ts";
import { EntryMetadataForm } from "./settings-panel.tsx";
import { SourceLoadError } from "./source-content.tsx";
import { TranslationDialogs } from "./translation-dialogs.tsx";
import { TranslationJumps } from "./translation-frame.tsx";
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
			<SideEditor key={key} {...props} adopt={adopt} pushToast={pushToast} />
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
	const translation = useEditorTranslation({ ctrl, openSettings: () => undefined, onOpenEntry, pushToast });
	const { data, session, state, setVersion, isPublishedView } = ctrl;

	if (!session || !state || !data.collection) {
		if (data.untranslatedSource && locale !== undefined) {
			return (
				<UntranslatedSidePanel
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

	const currentTitle = String(state.draft.fields[data.titleKey] ?? "") || m.list.untitled;
	const isPersisted = state.entry.id !== NEW_ENTRY;
	const status = saveStatus(state);
	const saveLabel =
		status === "saving"
			? m.editor.saving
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
				width="md"
				title={currentTitle}
				closeLabel={m.editor.panel.closeDetail}
				onClose={ctrl.requestBack}
				headerActions={
					<div className="flex items-center gap-1.5">
						{translation.entry ? <EditorLocaleMenu translation={translation} /> : null}
						{isPublishedView ? (
							<span className="pe-1 text-ink-soft text-type-caption tabular-nums">
								{publishedAt ? m.editor.publishedAtMeta(m.format.date(publishedAt)) : m.editor.version.published}
							</span>
						) : (
							<StatusDot status={ctrl.publishProps.status} label={m.list.statusLabels[ctrl.publishProps.status]} />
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
								{saveLabel}
							</output>
							<div className="flex items-center gap-1.5">
								<Button
									variant="secondary"
									size="md"
									disabled={!isDirty(state) || ctrl.publishProps.actionPending}
									onClick={() => void session.save()}
								>
									{m.editor.save}
								</Button>
								<PublishSplitControl
									isPersisted={isPersisted}
									onViewPublished={() => setVersion("published")}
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
						{translation.isTranslation && !isPublishedView ? <TranslationJumps translation={translation} /> : null}
						{translation.failed && !isPublishedView ? <SourceLoadError onRetry={translation.retry} /> : null}
						<EntryMetadataForm
							collection={data.collection}
							slug={formSource.slug}
							fields={formSource.fields}
							renderSource={(key, label) => <FieldSourceNote translation={translation} fieldKey={key} name={label} />}
							{...ctrl.formProps}
						/>
					</div>
				)}
			</FloatingPanel>

			<EditorDialogs {...ctrl.dialogProps} />
			<TranslationDialogs translation={translation} />
		</>
	);
}
