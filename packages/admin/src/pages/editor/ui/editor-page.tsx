import { ScrollArea, StatusBar, Textarea } from "@monti-cms/ui";
import { type ReactNode, useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import type { UploadTransport } from "../../../entities/media/api/upload.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { BodyEditor, type BodyEditorHandle, type BodyHistory } from "./body-editor.tsx";
import { EditorDialogs, EditorFallbackState, PublishedEntryView } from "./editor-states.tsx";
import { EditorHeaderBar } from "./editor-topbar-controls.tsx";
import { EntryMetadataForm, SettingsPanel } from "./settings-panel.tsx";
import { isOnLastLine } from "./title-caret.ts";
import { useEditorController } from "./use-editor-controller.ts";

export interface EditorPageProps {
	collection: string;
	id: string;
	locale?: string;
	template?: string;
	folder?: string;
	/** 자동 저장 디바운스 대기 시간(ms). 기본 1200ms. */
	autosaveDelayMs?: number;
	/** 파일 바이트를 보내는 전송기. 없으면 받은 업로드 주소로 바로 올린다. */
	uploadTransport?: UploadTransport;
	aiLauncher?: ReactNode;
	onBack: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	/** 호스트 블로그의 실제 미리보기 연결. 있을 때만 상단 미리보기 버튼이 보인다. */
	onPreview?: (entry: Entry) => void;
	onDirtyChange?: (dirty: boolean) => void;
	onAllowNavigation?: () => void;
}

/** 글 편집 화면(슬라이스 1: 기본 편집 · 스키마 필드 · 저장 · 발행 · 충돌). */
export function EditorPage({ uploadTransport, ...props }: EditorPageProps) {
	return (
		<MediaWorkspace uploadTransport={uploadTransport}>
			<EditorScreen {...props} />
		</MediaWorkspace>
	);
}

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
	onDirtyChange,
	onAllowNavigation,
}: Omit<EditorPageProps, "uploadTransport">) {
	const m = useMessages();
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [history, setHistory] = useState<BodyHistory>({ canUndo: false, canRedo: false });
	const bodyEditorRef = useRef<BodyEditorHandle | null>(null);
	const settingsButtonRef = useRef<HTMLButtonElement | null>(null);

	const ctrl = useEditorController({
		collectionKey,
		id,
		locale,
		template,
		folder,
		autosaveDelayMs,
		onBack,
		onOpenEntry,
		onOpenSettings: () => setSettingsOpen(true),
		onPreview,
		onDirtyChange,
		onAllowNavigation,
	});
	const { data, save, actions, version, setVersion, isPublishedView, readyForCurrent } = ctrl;

	if (!readyForCurrent || !data.collection || !save.draft || !save.savedEntry) {
		const kind = data.isNotFound ? "notFound" : data.isError ? "error" : "loading";
		return <EditorFallbackState kind={kind} aiLauncher={aiLauncher} onBack={onBack} onRetry={data.retryLoad} />;
	}

	const currentTitle = String(save.draft.fields[data.titleKey] ?? "");
	const folderChain = save.draft.folder_id ? folderPath(data.folders, save.draft.folder_id) : [];
	const folderFullPath = folderChain.length > 0 ? folderChain.map((item) => item.name).join(" / ") : null;
	const folderLabel =
		folderChain.length > 1 ? `… / ${folderChain[folderChain.length - 1]?.name ?? ""}` : folderFullPath;
	const isPersisted = save.savedEntry.id !== NEW_ENTRY;
	const panelSource = isPublishedView && data.publishedEntry ? data.publishedEntry : save.draft;

	function closeSettingsAndRestoreFocus() {
		setSettingsOpen(false);
		requestAnimationFrame(() => settingsButtonRef.current?.focus());
	}

	return (
		<div className={`flex h-full min-h-0 flex-1 flex-col bg-frame px-2 pt-2 ${aiLauncher ? "pb-0" : "pb-2"}`}>
			<div className="relative flex min-h-0 min-w-0 flex-1 gap-2">
				<section
					data-monti-surface="block"
					className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-block bg-block"
				>
					<EditorHeaderBar
						folderLabel={folderLabel}
						folderTitle={folderFullPath}
						title={currentTitle}
						publishedAt={data.publishedEntry?.published_at ?? save.savedEntry.published_at}
						status={actions.status}
						hasPublished={actions.hasPublished}
						isPersisted={isPersisted}
						hasBody={data.hasBody}
						version={version}
						saveStatus={save.saveStatus}
						dirty={save.dirty}
						history={history}
						settingsOpen={settingsOpen}
						actionPending={actions.actionPending}
						hasPreview={Boolean(onPreview)}
						settingsButtonRef={settingsButtonRef}
						onBack={ctrl.requestBack}
						onSave={() => void save.saveNow()}
						onUndo={() => bodyEditorRef.current?.undo()}
						onRedo={() => bodyEditorRef.current?.redo()}
						onVersionChange={setVersion}
						onPreview={() => void actions.preview()}
						onToggleSettings={() => setSettingsOpen((prev) => !prev)}
						onPublish={() => void actions.publish()}
						onUnpublish={() => actions.setUnpublishConfirmOpen(true)}
						onRequestRevert={() => actions.setRevertConfirmOpen(true)}
						onDuplicate={() => void actions.duplicate()}
						onRequestTrash={actions.requestTrash}
					/>
					<ScrollArea fade>
						{isPublishedView ? (
							<PublishedEntryView
								collection={data.collection}
								hasBody={data.hasBody}
								titleKey={data.titleKey}
								publishedEntry={data.publishedEntry}
								isLoading={data.isPublishedLoading}
								isError={data.isPublishedError}
								relationsByCollection={data.relationsByCollection}
								onRetry={data.retryPublished}
							/>
						) : data.hasBody ? (
							<div className="flex justify-center px-20 py-12">
								<div className="flex w-full max-w-2xl flex-col gap-5">
									<Textarea
										variant="title"
										rows={1}
										autoFocus={id === NEW_ENTRY}
										value={currentTitle}
										placeholder={m.editor.titlePlaceholder}
										aria-label={m.editor.title}
										onKeyDown={(event) => {
											if (event.nativeEvent.isComposing || event.keyCode === 229) return;
											const leaves = event.key === "ArrowDown" && !event.shiftKey && isOnLastLine(event.currentTarget);
											if (event.key === "Enter" || leaves) {
												event.preventDefault();
												bodyEditorRef.current?.focusStart();
											}
										}}
										onChange={(event) => {
											const cleaned = event.target.value.replace(/\r?\n/g, " ");
											save.updateDraft((prev) => ({
												...prev,
												fields: { ...prev.fields, [data.titleKey]: cleaned },
											}));
										}}
									/>
									<BodyEditor
										// 글을 새로 불러오면(최신본 · 발행본으로 되돌리기) 되돌리기 이력까지 새로 시작한다.
										key={save.docVersion}
										doc={save.draft.body ?? { blocks: [] }}
										handleRef={bodyEditorRef}
										onChange={save.setBody}
										onHistoryChange={setHistory}
										onPendingUploadsChange={ctrl.setUploading}
									/>
								</div>
							</div>
						) : (
							<div className="flex justify-center px-8 py-10">
								<div className="flex w-full max-w-xl flex-col gap-4">
									<EntryMetadataForm
										collection={data.collection}
										slug={save.draft.slug}
										fields={save.draft.fields}
										{...ctrl.formProps}
									/>
								</div>
							</div>
						)}
					</ScrollArea>
				</section>

				{data.hasBody && settingsOpen && !(isPublishedView && data.isPublishedError) ? (
					<div className="flex flex-none max-lg:absolute max-lg:inset-y-0 max-lg:end-0 max-lg:z-30 max-lg:max-w-[calc(100%-1rem)]">
						<SettingsPanel
							collection={data.collection}
							slug={panelSource.slug}
							fields={panelSource.fields}
							omitFieldKey={data.titleKey}
							loading={isPublishedView && !data.publishedEntry}
							onClose={closeSettingsAndRestoreFocus}
							{...ctrl.formProps}
						/>
					</div>
				) : null}
			</div>

			{aiLauncher ? <StatusBar assistant={aiLauncher} /> : null}

			<EditorDialogs {...ctrl.dialogProps} />
		</div>
	);
}
