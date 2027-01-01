import "./editor.css";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Block, Doc } from "../../../data/types.ts";
import { usePickMedia } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { blockDefinitions, blockRegistry, type SiteRegistry, schemaKeyOf } from "../model/block-registry.ts";
import { docToTiptap } from "../model/doc-adapter.ts";
import { markRegistry } from "../model/mark-registry.ts";
import type { TiptapDoc } from "../model/tiptap-json.ts";
import { type BlockLinks, NO_LINKS, previewDoc, type RemovedBlockStatus } from "../model/translation-model.ts";
import { AttrRequestCard } from "./attr-request-card.tsx";
import { BodyLinkCard } from "./body-link-card.tsx";
import { BodyMarkCard } from "./body-mark-card.tsx";
import { markView } from "./custom-mark.ts";
import { BlockTools } from "./engine/block-tools.tsx";
import { type AttrRequest, type BodyHost, BodyHostProvider, type PluginSlashRequest } from "./engine/body-host.tsx";
import { BodySessionProvider, docOf, useOpenSession } from "./engine/body-session.tsx";
import { CustomTools } from "./engine/custom-tools.tsx";
import { createEditorExtensions } from "./engine/extensions.ts";
import { pasteRules } from "./engine/paste-rules.ts";
import { useTranslationMarks } from "./engine/plugin-input.ts";
import { buildSlashItems } from "./engine/slash-items.ts";
import type { SourceMark } from "./engine/source-decorations.ts";
import type { SourcePlaceholders } from "./engine/source-placeholder.ts";
import { TableTools } from "./engine/table-tools.tsx";
import { UploadCard } from "./engine/upload-card.tsx";
import { type BodyEditorHandle, type BodyHistory, useBodyHandle, useHistoryReport } from "./engine/use-body-handle.ts";
import { useBodyMode } from "./engine/use-body-mode.ts";
import { type UploadFolder, type UploadTracker, useBodyUploads } from "./engine/use-body-uploads.ts";
import { type CursorBlock, useCursorBlock } from "./engine/use-cursor-block.ts";
import { escapeFromBody, useOutsidePress } from "./engine/use-dismiss.ts";
import { useFloatingTools } from "./engine/use-floating-tools.ts";
import { useReadOnlyDoc } from "./engine/use-read-only-doc.ts";
import { useSlashMenu } from "./engine/use-slash-menu.ts";
import { useWriteBelow } from "./engine/use-write-below.ts";
import { FormattingToolbar } from "./formatting-toolbar.tsx";
import { LinkTargetMark, useLinkPress, useLinkTarget } from "./link-target.tsx";
import { DockedModeBar } from "./mode-dock.tsx";
import { OrphanTools } from "./orphan-tools.tsx";
import { PluginSlashPopover, usePluginSlashItems } from "./plugin-slash-popover.tsx";
import { SlashMenu } from "./slash-menu.tsx";

export interface BodyEditorProps {
	/**
	 * 처음 보일 문서. 나중에 통째로 바꾸려면 `key`를 바꿔 새로 만든다. 그래야 되돌리기가 앞 문서로 넘어가지 않는다.
	 * 사이트의 맞춤 블록 구성이 바뀌면 이 문서로 다시 열리므로 `onChange`로 받은 문서를 이어서 준다.
	 * 읽기 전용이면 되돌리기가 없어, 다른 문서(참조)를 주면 그 자리에서 바꿔 그린다(다시 읽은 원문).
	 */
	doc: Doc;
	readOnly?: boolean;
	/** 모달 · 카드 안의 컴팩트 모드: 왼쪽 블록 손잡이(`+ · ⋮⋮`) 여백을 없애고 최소 높이를 줄인다. */
	compact?: boolean;
	handleRef?: RefObject<BodyEditorHandle | null>;
	onChange?: (next: Doc) => void;
	onHistoryChange?: (next: BodyHistory) => void;
	/** 커서가 다른 블록으로 옮겨 가거나 본문에서 초점이 떠날 때 알린다. */
	onCursorChange?: (next: CursorBlock | null) => void;
	/** 본문에 올리는 파일이 생기고 끝날 때마다 알린다. 편집기가 사라지면 남은 올리기도 그만둔다. */
	uploadTracker?: UploadTracker;
	/** 본문에 바로 올리는 파일을 둘 미디어 폴더. 없으면 최상위다. */
	uploadFolder?: UploadFolder;
	/** 클릭 연결 모드가 켜졌는지. 켜지면 본문 블록을 클릭해 연결 대상으로 고른다. */
	linking?: boolean;
	onPickBlock?: (blockId: string) => void;
	/** 연결할 수 있는 블록 id(저장된 초안의 블록). 없으면 모든 말단 블록이다. */
	linkable?: ReadonlySet<string>;
	/** 원문에서 삭제되었으나 번역 본문에 남아 있는 블록들. */
	removedBlocks?: readonly RemovedBlockStatus[];
	openRemovedId?: string | null;
	onOpenRemovedChange?: (sourceId: string | null) => void;
	/** 열린 원문 삭제 카드가 초점을 `번역 유지`로 옮길지. 바로 가기가 열면 `false`다. */
	removedInitialFocus?: boolean;
	onKeepRemoved?: (sourceId: string) => void;
	onDeleteRemoved?: (sourceId: string, targetBlockId: string) => void;
	/** 원문 블록 `id`마다 이어진 번역 블록. 원문 글이면 비었고, 아직 읽지 못했으면 `null`이다. */
	blockLinks?: BlockLinks | null;
	/** 번역 블록 `id`마다, 비어 있는 동안 보일 원문 자리 표시. */
	placeholders?: SourcePlaceholders;
	/** 읽기 전용 원문 칸에서 블록 `id`마다의 확인 상태 · 강조. 블록에 `data-source-*`로 붙는다. */
	sourceMarks?: ReadonlyMap<string, SourceMark>;
}

/** 커서가 스크롤 칸 위 · 아래 끝에서 이만큼(px) 안쪽에 남게 스크롤한다. 위 48px은 떠 있는 모서리 막대가 덮으므로 그 8px 아래다. */
const CARET_ROOM = { top: 56, right: 0, bottom: 16, left: 0 };

/**
 * TipTap 기반 본문 리치 텍스트 편집기. 읽기 전용이면 같은 모습에서 고치는 것만 빠진다. 사이트의 맞춤 블록이나 맞춤 마크의 종류, 마크를 걸 수 있는 곳이 바뀌면 새
 * 구성으로 다시 연다. 컴포넌트나 속성 스키마만 바뀌면 편집기를 그대로 둔다.
 */
export function BodyEditor(props: BodyEditorProps) {
	const { blocks, marks, editorMarks } = useSiteBlocks();
	const site = useMemo(
		() => ({ blocks: blockRegistry(blocks), marks: markRegistry(marks, editorMarks) }),
		[blocks, marks, editorMarks],
	);
	return <BodySurface {...props} key={schemaKeyOf(site)} site={site} />;
}

/** 맞춤 블록 · 마크 구성 하나로 연 편집기. */
function BodySurface({
	doc,
	readOnly = false,
	compact = false,
	handleRef,
	onChange,
	onHistoryChange,
	onCursorChange,
	uploadTracker,
	uploadFolder,
	linking = false,
	onPickBlock,
	linkable,
	removedBlocks,
	openRemovedId,
	onOpenRemovedChange,
	removedInitialFocus,
	onKeepRemoved,
	onDeleteRemoved,
	placeholders,
	blockLinks = NO_LINKS,
	sourceMarks,
	site,
}: BodyEditorProps & { site: SiteRegistry }) {
	const m = useMessages();
	const pick = usePickMedia();
	const [asked, setAsked] = useState<AttrRequest | null>(null);
	const [pluginSlash, setPluginSlash] = useState<PluginSlashRequest | null>(null);
	const { blocks: registry, marks } = site;
	const host: BodyHost = {
		readOnly,
		registry,
		marks,
		askAttrs: setAsked,
		openPluginSlash: setPluginSlash,
		pickMedia: ({ kind, ...request }) => pick({ imageOnly: kind === "image", ...request }),
	};
	const { uploads, start, retry, dismiss } = useBodyUploads(uploadTracker, uploadFolder);
	const pluginSlashItems = usePluginSlashItems();
	const slashItems = useMemo(
		() => buildSlashItems(m.editor.slash.items, registry, pluginSlashItems),
		[m.editor.slash.items, registry, pluginSlashItems],
	);
	const slash = useSlashMenu(slashItems, host);

	const opened = useRef(site);
	const { blocks, editorMarks, codeEditor } = useSiteBlocks();
	/** 붙여넣는 때의 정의. 속성 스키마만 바뀌면 편집기를 새로 열지 않는다. */
	const live = useRef({ definitions: blocks, site, codeEditor, readOnly });
	live.current = { definitions: blocks, site, codeEditor, readOnly };
	const extensions = useMemo(
		() =>
			createEditorExtensions(
				m,
				opened.current.blocks,
				opened.current.marks,
				() => live.current.site.marks,
				() => (live.current.readOnly ? undefined : live.current.codeEditor),
			),
		[m],
	);
	const pasting = useMemo(
		() => pasteRules(start, () => ({ ...live.current.site, definitions: blockDefinitions(live.current.definitions) })),
		[start],
	);
	const content = useRef<TiptapDoc>(null);
	content.current ??= docToTiptap(doc, registry, marks);

	const editor: Editor | null = useEditor({
		extensions,
		content: content.current,
		editable: !readOnly,
		// 기본 스타일은 `editor.css`에 있다. 끼워 넣으면 고칠 수 없는 요소의 공백 규칙이 사이트 컴포넌트의 것을 덮는다.
		injectCSS: false,
		editorProps: {
			...pasting,
			scrollThreshold: CARET_ROOM,
			scrollMargin: { top: CARET_ROOM.top, right: 5, bottom: CARET_ROOM.bottom, left: 5 },
			attributes: readOnly ? {} : { role: "textbox", "aria-multiline": "true", "aria-label": m.editor.body },
			handleKeyDown: (_view, event) => slash.handleKeyDown(editor, event) || escapeFromBody(editor, event),
		},
		onUpdate: ({ editor: instance, transaction }) => {
			if (transaction.docChanged) onChange?.(docOf(instance.state.doc));
		},
		onTransaction: ({ editor: instance, transaction }) => {
			if (!readOnly) slash.track(instance, transaction);
		},
	});

	useEffect(() => {
		if (!editor || editor.isDestroyed) return;
		if (editor.isEditable !== !readOnly) editor.setEditable(!readOnly, false);
		if (readOnly) {
			slash.close();
			setAsked(null);
			setPluginSlash(null);
		}
	}, [editor, readOnly, slash.close]);

	useHistoryReport(editor, onHistoryChange);
	useCursorBlock(editor, onCursorChange);
	useTranslationMarks(editor, readOnly, removedBlocks, placeholders, sourceMarks);
	useReadOnlyDoc(editor, readOnly, doc, site);
	useBodyHandle(editor, site, handleRef);
	const { tool, close: closeTool } = useFloatingTools(editor, readOnly, (type) => {
		const definition = marks.get(type);
		return definition !== undefined && markView(editorMarks, definition).form.hasCard;
	});
	const markOfTool = tool?.kind === "mark" ? marks.get(tool.type) : undefined;
	useOutsidePress(editor?.view.dom ?? null, slash.command !== null, slash.close);
	useWriteBelow(editor, readOnly);
	const picking = useBodyMode(editor, readOnly || linking);
	const isPicking = picking.mode !== null;
	const body = useOpenSession({
		editor,
		scope: useId(),
		readOnly,
		marks,
		blockLinks: blockLinks ?? undefined,
		picking,
	});
	const linkPress = useLinkPress(linking ? onPickBlock : undefined);
	const linkTarget = useLinkTarget(editor, linking && !readOnly, linkable);

	return (
		<BodyHostProvider value={host}>
			<BodySessionProvider value={body}>
				<div
					className={
						compact
							? "ma-editor-canvas relative [[data-slot=dialog-body]_&:not([data-readonly])_.ProseMirror]:min-h-14"
							: "ma-editor-canvas relative [[data-slot=dialog-body]_&:not([data-readonly])_.ProseMirror]:min-h-32"
					}
					data-code-scope={body.scope}
					data-readonly={readOnly || undefined}
					data-linking={linking || undefined}
					data-link-hit={linkTarget ? "" : undefined}
					{...linkPress}
				>
					<EditorContent editor={editor} />
					{editor && !readOnly && !linking && !isPicking ? (
						<>
							{compact ? null : <BlockTools editor={editor} onAdded={() => slash.openLine(editor)} />}
							<TableTools editor={editor} />
							<CustomTools editor={editor} />
						</>
					) : null}
					{editor && linkTarget ? <LinkTargetMark editor={editor} target={linkTarget} /> : null}
					{editor && !readOnly && removedBlocks && removedBlocks.length > 0 && onKeepRemoved && onDeleteRemoved ? (
						<OrphanTools
							editor={editor}
							removedBlocks={removedBlocks}
							renderPreview={(block) => <SourceBlockPreview block={block} />}
							linking={linking}
							openId={openRemovedId}
							onOpenChange={onOpenRemovedChange}
							initialFocus={removedInitialFocus}
							onKeep={onKeepRemoved}
							onDelete={onDeleteRemoved}
						/>
					) : null}
					{editor && !readOnly && slash.command ? (
						<SlashMenu
							editor={editor}
							command={slash.command}
							items={slash.items}
							selectedIndex={slash.index}
							onHover={slash.setIndex}
							onSelect={(item) => slash.choose(editor, item)}
						/>
					) : null}
					{editor && !readOnly && asked ? (
						<AttrRequestCard editor={editor} request={asked} onClose={() => setAsked(null)} />
					) : null}
					{editor && !readOnly && pluginSlash ? (
						<PluginSlashPopover
							editor={editor}
							site={site}
							request={pluginSlash}
							onClose={() => setPluginSlash(null)}
						/>
					) : null}
					{editor && picking.mode ? (
						<DockedModeBar editor={editor} mode={picking.mode} onConfirm={picking.confirm} onLeave={picking.leave} />
					) : null}
					{editor && tool?.kind === "bar" && !isPicking ? (
						<FormattingToolbar editor={editor} onClose={closeTool} />
					) : null}
					{editor && tool?.kind === "link" ? (
						<BodyLinkCard key={tool.pos} editor={editor} pos={tool.pos} readOnly={readOnly} onClose={closeTool} />
					) : null}
					{editor && tool?.kind === "mark" && markOfTool && !isPicking ? (
						<BodyMarkCard
							key={`${tool.type} ${tool.pos}`}
							editor={editor}
							pos={tool.pos}
							definition={markOfTool}
							onClose={closeTool}
						/>
					) : null}
					{uploads.map((upload) =>
						createPortal(
							<UploadCard
								upload={upload}
								onRetry={() => editor && retry(editor.view, upload)}
								onDismiss={() => editor && dismiss(editor.view, upload)}
							/>,
							upload.dom,
							upload.id,
						),
					)}
				</div>
			</BodySessionProvider>
		</BodyHostProvider>
	);
}

/** 원문 블록 하나의 읽기 전용 미리보기(`바뀜` 카드의 이전 · 현재 원문, `원문 삭제` 카드). 본문과 같은 렌더러로 그린다. */
export function SourceBlockPreview({ block }: { block: Block }) {
	const doc = useMemo(() => previewDoc(block), [block]);
	return <BodyEditor doc={doc} readOnly />;
}
