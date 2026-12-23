import { EditorShell, ScrollArea, StatusDot } from "@monti-cms/ui";
import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { StatusBarScope, StatusBarStart } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { PublishCopyScope, usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isDirty, saveStatus } from "../model/editor-session.ts";
import type { BodyEditorHandle, BodyHistory } from "./body-editor.tsx";
import { EditorCanvas } from "./editor-canvas.tsx";
import { EditorDialogs, EditorFallbackState, EditorToastView, PublishedEntryView } from "./editor-states.tsx";
import { EditorIssuesList, useEditorStatusBar } from "./editor-status-bar.tsx";
import { EditorHeaderBar } from "./editor-topbar-controls.tsx";
import { fieldSourceNote } from "./field-source-note.tsx";
import type { LeaveGuard } from "./leave-guard.ts";
import { EditorLocaleMenu } from "./locale-switcher.tsx";
import { type EditorToast, useEditorToast } from "./notice-text.ts";
import { SettingsPanel } from "./settings-panel.tsx";
import { TranslationDialogs } from "./translation-dialogs.tsx";
import { SourceHeader, SourceOpenButton, TranslationFrame, useSourcePane } from "./translation-frame.tsx";
import { UntranslatedEntry } from "./untranslated-entry.tsx";
import { useEditorController } from "./use-editor-controller.ts";
import { useSessionKey } from "./use-editor-session.ts";
import { useEditorTranslation } from "./use-editor-translation.ts";
import { useSourceAligned } from "./use-split-ratio.ts";

export interface EditorPageProps {
	collection: string;
	id: string;
	locale?: string;
	template?: string;
	folder?: string;
	/** 자동 저장 디바운스 대기 시간(ms). 기본 3500ms. */
	autosaveDelayMs?: number;
	onBack: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	/** 호스트 블로그의 실제 미리보기 연결. 있을 때만 상단 미리보기 버튼이 보인다. */
	onPreview?: (entry: Entry) => void;
	/** 라우터가 이동하기 전에 이 편집기에 나가도 되는지 묻게 등록하는 곳. */
	leaveGuard?: LeaveGuard;
}

/**
 * 글 편집 화면(슬라이스 1: 기본 편집 · 스키마 필드 · 저장 · 발행 · 충돌). 언어 메뉴 · 발행 상태와 `확인할 일`은 앱 공통 상태 줄에 선다
 * (앱 틀 밖이면 화면 아래에 따로 선다).
 */
export function EditorPage(props: EditorPageProps) {
	return (
		<StatusBarScope>
			<PublishCopyScope collection={props.collection}>
				<EditorPageBody {...props} />
			</PublishCopyScope>
		</StatusBarScope>
	);
}

function EditorPageBody(props: EditorPageProps) {
	// 글을 바꿔도 지금처럼 유지되는 화면 상태(글 설정 패널 열림, 행 맞춤, 토스트)는 세션 바깥에 둔다.
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [sourceAligned, setSourceAligned] = useSourceAligned();
	const { toast, pushToast } = useEditorToast();
	const { key, adopt } = useSessionKey({
		collection: props.collection,
		id: props.id,
		locale: props.locale,
		template: props.template,
		folder: props.folder,
	});
	return (
		<MediaWorkspace>
			<EditorScreen
				key={key}
				{...props}
				adopt={adopt}
				pushToast={pushToast}
				settingsOpen={settingsOpen}
				setSettingsOpen={setSettingsOpen}
				sourceAligned={sourceAligned}
				setSourceAligned={setSourceAligned}
			/>
			<EditorToastView toast={toast} />
		</MediaWorkspace>
	);
}

interface EditorScreenProps extends EditorPageProps {
	adopt: (entry: Entry) => void;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
	settingsOpen: boolean;
	setSettingsOpen: Dispatch<SetStateAction<boolean>>;
	sourceAligned: boolean;
	setSourceAligned: (next: boolean) => void;
}

/** 발행본 보기의 발행 시각. 상태 줄 왼쪽에서 초안의 상태 표시(`StatusDot`)와 같은 자리에 선다. */
function PublishedAtText({ publishedAt }: { publishedAt: Date | null }) {
	const m = useMessages();
	const copy = usePublishCopy();
	return (
		<span className="truncate px-1.5 tabular-nums first:ps-2.5">
			{publishedAt ? copy.publishedAt(m.format.date(publishedAt)) : copy.publishedVersion}
		</span>
	);
}

/** 글 하나를 여는 안쪽. 세션 키가 바뀌면 새로 마운트된다. */
function EditorScreen({
	collection: collectionKey,
	id,
	locale,
	template,
	folder,
	autosaveDelayMs = 3500,
	onBack,
	onOpenEntry,
	onPreview,
	leaveGuard,
	adopt,
	pushToast,
	settingsOpen,
	setSettingsOpen,
	sourceAligned,
	setSourceAligned,
}: EditorScreenProps) {
	const copy = usePublishCopy();
	const [history, setHistory] = useState<BodyHistory>({ canUndo: false, canRedo: false });
	const bodyEditorRef = useRef<BodyEditorHandle | null>(null);
	const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
	const startedFromUntranslatedRef = useRef(false);

	const openSettings = () => setSettingsOpen(true);
	const ctrl = useEditorController({
		collectionKey,
		id,
		locale,
		template,
		folder,
		autosaveDelayMs,
		onBack,
		onOpenEntry,
		onOpenSettings: openSettings,
		onPreview,
		leaveGuard,
		adopt,
		pushToast,
	});
	const translation = useEditorTranslation({ ctrl, openSettings, onOpenEntry, pushToast, bodyEditorRef });
	const { data, session, state, version, setVersion, isPublishedView } = ctrl;
	const issues = useEditorStatusBar({ ctrl, translation, collection: collectionKey, id, locale });
	const { isTranslation, jump } = translation;
	const pane = useSourcePane(translation.entry?.source_locale ?? "", jump.setPaneOpen);

	if (!session || !state || !data.collection) {
		if (data.untranslatedSource && locale !== undefined) {
			startedFromUntranslatedRef.current = true;
			return (
				<UntranslatedEntry
					source={data.untranslatedSource}
					locale={locale}
					siteLocales={data.schema?.locales ?? []}
					titleKey={data.titleKey}
					onBack={onBack}
					onOpenEntry={onOpenEntry}
					pushToast={pushToast}
				/>
			);
		}
		const kind = data.isNotFound ? "notFound" : data.isError ? "error" : "loading";
		return <EditorFallbackState kind={kind} onBack={onBack} onRetry={data.retryLoad} />;
	}

	const currentTitle = String(state.draft.fields[data.titleKey] ?? "");
	const sourceFields = isTranslation && !isPublishedView ? translation.source?.fields : undefined;
	const sourceTitle = String(sourceFields?.[data.titleKey] ?? "");
	const isPersisted = state.entry.id !== NEW_ENTRY;
	const panelSource = isPublishedView && data.publishedEntry ? data.publishedEntry : state.draft;

	const rowAligned = isTranslation && jump.paneOpen && sourceAligned;

	function closeSettingsAndRestoreFocus() {
		setSettingsOpen(false);
		settingsButtonRef.current?.focus();
	}

	return (
		<>
			<EditorShell
				flushBottom
				sidePanel={
					settingsOpen && !(isPublishedView && data.isPublishedError) ? (
						<SettingsPanel
							collection={data.collection}
							slug={panelSource.slug}
							fields={panelSource.fields}
							omitFieldKey={data.titleKey}
							loading={isPublishedView && !data.publishedEntry}
							onClose={closeSettingsAndRestoreFocus}
							renderSource={(key, label) => fieldSourceNote(translation, key, label)}
							sourceValues={sourceFields}
							{...ctrl.formProps}
						/>
					) : undefined
				}
			>
				<EditorHeaderBar
					isPersisted={isPersisted}
					version={version}
					saveStatus={saveStatus(state)}
					dirty={isDirty(state)}
					history={history}
					settingsOpen={settingsOpen}
					hasPreview={Boolean(onPreview)}
					settingsButtonRef={settingsButtonRef}
					sourceControl={isTranslation && !jump.paneOpen ? <SourceOpenButton {...pane.openProps} /> : undefined}
					onBack={ctrl.requestBack}
					onSave={() => void session.save()}
					onUndo={() => bodyEditorRef.current?.undo()}
					onRedo={() => bodyEditorRef.current?.redo()}
					onVersionChange={setVersion}
					onPreview={() => void ctrl.preview()}
					onToggleSettings={() => setSettingsOpen((prev) => !prev)}
					{...ctrl.publishProps}
				/>
				<TranslationFrame
					translation={translation}
					aligned={sourceAligned}
					header={
						<SourceHeader {...pane.closeProps} align={{ aligned: sourceAligned, onAlignedChange: setSourceAligned }} />
					}
				>
					<ScrollArea scroll={!rowAligned} corner="none">
						{isPublishedView ? (
							<PublishedEntryView
								titleKey={data.titleKey}
								publishedEntry={data.publishedEntry}
								isLoading={data.isPublishedLoading}
								isError={data.isPublishedError}
								onRetry={data.retryPublished}
							/>
						) : (
							<EditorCanvas
								title={currentTitle}
								titlePlaceholder={sourceTitle || undefined}
								autoFocus={id === NEW_ENTRY || startedFromUntranslatedRef.current}
								doc={state.draft.body}
								docVersion={state.docVersion}
								linking={translation.linkingSourceId !== null}
								onPickBlock={translation.pickLinkTarget}
								linkable={translation.linkableBlockIds}
								placeholders={translation.placeholders}
								removedBlocks={translation.removedBlocks}
								openRemovedId={translation.jump.openRemoved}
								onOpenRemovedChange={translation.jump.setOpenRemoved}
								removedInitialFocus={translation.jump.removedInitialFocus}
								onKeepRemoved={(sourceId) => {
									translation.jump.setOpenRemoved(null);
									translation.confirmBlock(sourceId, null);
								}}
								onDeleteRemoved={(sourceId, targetBlockId) => {
									translation.jump.setOpenRemoved(null);
									if (!bodyEditorRef.current?.deleteBlock(targetBlockId)) return;
									translation.confirmBlock(sourceId, null, { saveFirst: true });
								}}
								handleRef={bodyEditorRef}
								onTitleChange={(title) =>
									session.edit((prev) => ({ ...prev, fields: { ...prev.fields, [data.titleKey]: title } }))
								}
								onTitleFocusChange={translation.setTitleFocused}
								onBodyChange={(body) => session.edit((prev) => ({ ...prev, body }))}
								onHistoryChange={setHistory}
								onCursorChange={translation.setCursor}
								uploadTracker={session.uploadTracker}
							/>
						)}
					</ScrollArea>
				</TranslationFrame>
			</EditorShell>
			<EditorDialogs {...ctrl.dialogProps} />
			<TranslationDialogs translation={translation} />
			{/* 상태 줄 왼쪽: (다국어 저장된 글이면) 언어 메뉴와 그 옆의 발행 상태 · 발행 시각. */}
			<StatusBarStart>
				{translation.entry ? <EditorLocaleMenu translation={translation} /> : null}
				{isPublishedView ? (
					<PublishedAtText publishedAt={data.publishedEntry?.published_at ?? state.entry.published_at} />
				) : (
					<StatusDot status={ctrl.publishProps.status} label={copy.statusLabels[ctrl.publishProps.status]} />
				)}
			</StatusBarStart>
			<EditorIssuesList issues={issues} translation={translation} />
		</>
	);
}
