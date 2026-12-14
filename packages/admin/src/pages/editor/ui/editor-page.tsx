import { ScrollArea, Textarea } from "@monti-cms/ui";
import { type ReactNode, useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { BodyEditor, type BodyEditorHandle } from "./body-editor.tsx";
import { EditorDialogs, EditorFallbackState, PublishedEntryView } from "./editor-states.tsx";
import { EditorHeaderBar } from "./editor-topbar-controls.tsx";
import { EntryMetadataForm, SettingsPanel } from "./settings-panel.tsx";
import { useEditorController } from "./use-editor-controller.ts";

export interface EditorPageProps {
	collection: string;
	id: string;
	locale?: string;
	template?: string;
	folder?: string;
	/** 자동 저장 디바운스 대기 시간(ms). 기본 1200ms. */
	autosaveDelayMs?: number;
	sidebarToggle?: ReactNode;
	aiLauncher?: ReactNode;
	onBack: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	/** 호스트 블로그의 실제 미리보기 연결. 있을 때만 상단 미리보기 버튼이 보인다. */
	onPreview?: (entry: Entry) => void;
}

/** 글 편집 화면(슬라이스 1: 기본 편집 · 스키마 필드 · 저장 · 발행 · 충돌). */
export function EditorPage({
	collection: collectionKey,
	id,
	locale,
	template,
	folder,
	autosaveDelayMs = 1200,
	sidebarToggle,
	aiLauncher,
	onBack,
	onOpenEntry,
	onPreview,
}: EditorPageProps) {
	const m = useMessages();
	const [settingsOpen, setSettingsOpen] = useState(false);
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
	});
	const { data, save, actions, version, setVersion, isPublishedView, readyForCurrent } = ctrl;

	if (!readyForCurrent || !data.collection || !save.draft || !save.savedEntry) {
		const kind = data.isNotFound ? "notFound" : data.isError ? "error" : "loading";
		return (
			<EditorFallbackState
				kind={kind}
				sidebarToggle={sidebarToggle}
				aiLauncher={aiLauncher}
				onBack={onBack}
				onRetry={data.retryLoad}
			/>
		);
	}

	const currentTitle = String(save.draft.fields[data.titleKey] ?? "");
	const folderChain = save.draft.folder_id ? folderPath(data.folders, save.draft.folder_id) : [];
	const folderFullPath = folderChain.length > 0 ? folderChain.map((item) => item.name).join(" / ") : null;
	const folderLabel =
		folderChain.length > 1 ? `… / ${folderChain[folderChain.length - 1]?.name ?? ""}` : folderFullPath;
	const isPersisted = save.savedEntry.id !== NEW_ENTRY;
	const renderMedia = [...data.mediaById.values()].map((item) => ({
		id: item.id,
		url: item.url,
		width: item.width,
		height: item.height,
	}));
	const panelSource = isPublishedView && data.publishedEntry ? data.publishedEntry : save.draft;

	function closeSettingsAndRestoreFocus() {
		setSettingsOpen(false);
		requestAnimationFrame(() => settingsButtonRef.current?.focus());
	}

	return (
		<div className={`flex h-full min-h-0 flex-1 flex-col bg-surface-0 px-2 pt-2 ${aiLauncher ? "pb-0" : "pb-2"}`}>
			<div className="relative flex min-h-0 min-w-0 flex-1 gap-2">
				<section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface-1 shadow-card">
					<EditorHeaderBar
						sidebarToggle={sidebarToggle}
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
						settingsOpen={settingsOpen}
						actionPending={actions.actionPending}
						hasPreview={Boolean(onPreview)}
						settingsButtonRef={settingsButtonRef}
						onBack={ctrl.requestBack}
						onSave={() => void save.saveNow()}
						onVersionChange={setVersion}
						onPreview={() => void actions.preview()}
						onToggleSettings={() => setSettingsOpen((prev) => !prev)}
						onPublish={() => void actions.publish()}
						onUnpublish={() => actions.setUnpublishConfirmOpen(true)}
						onRequestRevert={() => actions.setRevertConfirmOpen(true)}
						onDuplicate={() => void actions.duplicate()}
						onRequestTrash={actions.requestTrash}
					/>
					<ScrollArea>
						{isPublishedView ? (
							<PublishedEntryView
								collection={data.collection}
								hasBody={data.hasBody}
								titleKey={data.titleKey}
								publishedEntry={data.publishedEntry}
								isLoading={data.isPublishedLoading}
								isError={data.isPublishedError}
								relationsByCollection={data.relationsByCollection}
								mediaById={data.mediaById}
								renderMedia={renderMedia}
								onRetry={data.retryPublished}
							/>
						) : data.hasBody ? (
							<div className="flex justify-center px-8 py-12">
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
											if (event.key === "Enter") {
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
										doc={save.draft.body ?? { blocks: [] }}
										docVersion={save.docVersion}
										handleRef={bodyEditorRef}
										onChange={save.setBody}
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
										missingKeys={save.missingKeys}
										slugError={save.slugError}
										relationsByCollection={data.relationsByCollection}
										mediaById={data.mediaById}
										onSlugChange={(next) => save.updateDraft((prev) => ({ ...prev, slug: next }))}
										onFieldChange={(key, value) =>
											save.updateDraft((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }))
										}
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
							missingKeys={isPublishedView ? [] : save.missingKeys}
							slugError={isPublishedView ? null : save.slugError}
							relationsByCollection={data.relationsByCollection}
							mediaById={data.mediaById}
							disabled={isPublishedView}
							loading={isPublishedView && !data.publishedEntry}
							onSlugChange={(next) => save.updateDraft((prev) => ({ ...prev, slug: next }))}
							onFieldChange={(key, value) =>
								save.updateDraft((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }))
							}
							onClose={closeSettingsAndRestoreFocus}
						/>
					</div>
				) : null}
			</div>

			{aiLauncher ? (
				<div data-slot="editor-bottom-bar" className="flex h-8 flex-none items-center justify-end gap-2 px-1">
					{aiLauncher}
				</div>
			) : null}

			<EditorDialogs {...ctrl.dialogProps} />
		</div>
	);
}
