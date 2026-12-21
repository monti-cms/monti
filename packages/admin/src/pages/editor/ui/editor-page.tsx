import { ScrollArea, StatusBar } from "@monti-cms/ui";
import { type Dispatch, type ReactNode, type SetStateAction, useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { isDirty, saveStatus } from "../model/editor-session.ts";
import type { BodyEditorHandle, BodyHistory } from "./body-editor.tsx";
import { EditorCanvas } from "./editor-canvas.tsx";
import { EditorDialogs, EditorFallbackState, EditorToastView, PublishedEntryView } from "./editor-states.tsx";
import { EditorHeaderBar } from "./editor-topbar-controls.tsx";
import { fieldSourceNote } from "./field-source-note.tsx";
import type { LeaveGuard } from "./leave-guard.ts";
import { EditorLocaleMenu } from "./locale-switcher.tsx";
import { type EditorToast, useEditorToast } from "./notice-text.ts";
import { SettingsPanel } from "./settings-panel.tsx";
import { TranslationDialogs } from "./translation-dialogs.tsx";
import { hasJumps, TranslationFrame, TranslationJumps, TranslationViewToggles } from "./translation-frame.tsx";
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
	/** 자동 저장 디바운스 대기 시간(ms). 기본 1200ms. */
	autosaveDelayMs?: number;
	aiLauncher?: ReactNode;
	onBack: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	/** 호스트 블로그의 실제 미리보기 연결. 있을 때만 상단 미리보기 버튼이 보인다. */
	onPreview?: (entry: Entry) => void;
	/** 라우터가 이동하기 전에 이 편집기에 나가도 되는지 묻게 등록하는 곳. */
	leaveGuard?: LeaveGuard;
}

/** 글 편집 화면(슬라이스 1: 기본 편집 · 스키마 필드 · 저장 · 발행 · 충돌). */
export function EditorPage(props: EditorPageProps) {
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

/** 글 하나를 여는 안쪽. 세션 키가 바뀌면 새로 마운트된다. */
function EditorScreen({
	collection: collectionKey,
	id,
	locale,
	template,
	folder,
	autosaveDelayMs = 1200,
	aiLauncher,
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

	if (!session || !state || !data.collection) {
		if (data.untranslatedSource && locale !== undefined) {
			startedFromUntranslatedRef.current = true;
			return (
				<UntranslatedEntry
					source={data.untranslatedSource}
					locale={locale}
					siteLocales={data.schema?.locales ?? []}
					titleKey={data.titleKey}
					aiLauncher={aiLauncher}
					onBack={onBack}
					onOpenEntry={onOpenEntry}
					pushToast={pushToast}
				/>
			);
		}
		const kind = data.isNotFound ? "notFound" : data.isError ? "error" : "loading";
		return <EditorFallbackState kind={kind} aiLauncher={aiLauncher} onBack={onBack} onRetry={data.retryLoad} />;
	}

	const currentTitle = String(state.draft.fields[data.titleKey] ?? "");
	const isPersisted = state.entry.id !== NEW_ENTRY;
	const panelSource = isPublishedView && data.publishedEntry ? data.publishedEntry : state.draft;

	// 다국어 저장된 글의 언어 메뉴와 바로 가기는 하단 상태 줄에 선다. 없을 때는 빈 요소를 넘기지 않아 줄이 서지 않는다.
	const barStart = translation.entry ? <EditorLocaleMenu translation={translation} /> : undefined;
	const barPlugins = hasJumps(translation) ? <TranslationJumps translation={translation} /> : undefined;
	const hasBar = Boolean(barStart || barPlugins || aiLauncher);
	const rowAligned = translation.isTranslation && translation.jump.paneOpen && sourceAligned;
	// 번역 글의 원문 칸 · 행 맞춤 토글은 상단바의 `글 설정` 앞에 선다. 원문 글에는 없다.
	const viewControls =
		translation.isTranslation && translation.entry ? (
			<TranslationViewToggles
				sourceLocale={translation.entry.source_locale}
				open={translation.jump.paneOpen}
				onOpenChange={translation.jump.setPaneOpen}
				aligned={sourceAligned}
				onAlignedChange={setSourceAligned}
			/>
		) : undefined;

	function closeSettingsAndRestoreFocus() {
		setSettingsOpen(false);
		settingsButtonRef.current?.focus();
	}

	return (
		<div className={`flex h-full min-h-0 flex-1 flex-col bg-frame px-2 pt-2 ${hasBar ? "pb-0" : "pb-2"}`}>
			<div className="@container relative flex min-h-0 min-w-0 flex-1 gap-2">
				<section
					data-monti-surface="block"
					className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-block bg-block"
				>
					<EditorHeaderBar
						title={currentTitle}
						publishedAt={data.publishedEntry?.published_at ?? state.entry.published_at}
						isPersisted={isPersisted}
						version={version}
						saveStatus={saveStatus(state)}
						dirty={isDirty(state)}
						history={history}
						settingsOpen={settingsOpen}
						hasPreview={Boolean(onPreview)}
						settingsButtonRef={settingsButtonRef}
						viewControls={viewControls}
						onBack={ctrl.requestBack}
						onSave={() => void session.save()}
						onUndo={() => bodyEditorRef.current?.undo()}
						onRedo={() => bodyEditorRef.current?.redo()}
						onVersionChange={setVersion}
						onPreview={() => void ctrl.preview()}
						onToggleSettings={() => setSettingsOpen((prev) => !prev)}
						{...ctrl.publishProps}
					/>
					<TranslationFrame translation={translation} aligned={sourceAligned}>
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
				</section>

				{settingsOpen && !(isPublishedView && data.isPublishedError) ? (
					<div
						className={
							!translation.isTranslation
								? "flex flex-none max-lg:absolute max-lg:inset-y-0 max-lg:end-0 max-lg:z-30 max-lg:max-w-[calc(100%-1rem)] max-lg:rounded-block max-lg:shadow-float"
								: translation.jump.paneOpen
									? "@max-5xl:absolute @max-5xl:inset-y-0 @max-5xl:end-0 @max-5xl:z-30 flex @max-5xl:max-w-[calc(100%-1rem)] flex-none @max-5xl:rounded-block @max-5xl:shadow-float"
									: // 번역 글은 상단바 토글이 둘 더 서서, 판이 좁으면 글 설정이 상단바를 밀지 않고 위에 뜬다.
										"@max-4xl:absolute @max-4xl:inset-y-0 @max-4xl:end-0 @max-4xl:z-30 flex @max-4xl:max-w-[calc(100%-1rem)] flex-none @max-4xl:rounded-block @max-4xl:shadow-float"
						}
					>
						<SettingsPanel
							collection={data.collection}
							slug={panelSource.slug}
							fields={panelSource.fields}
							omitFieldKey={data.titleKey}
							loading={isPublishedView && !data.publishedEntry}
							onClose={closeSettingsAndRestoreFocus}
							renderSource={(key, label) => fieldSourceNote(translation, key, label)}
							{...ctrl.formProps}
						/>
					</div>
				) : null}
			</div>

			{hasBar ? <StatusBar start={barStart} plugins={barPlugins} assistant={aiLauncher} /> : null}

			<EditorDialogs {...ctrl.dialogProps} />
			<TranslationDialogs translation={translation} />
		</div>
	);
}
