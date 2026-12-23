import "./editor.css";
import { redoDepth, undoDepth } from "@tiptap/pm/history";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { type RefObject, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import type { Block, Doc } from "../../../data/types.ts";
import { usePickMedia } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { docToTiptap, tiptapToDoc } from "../model/doc-adapter.ts";
import type { TiptapDoc } from "../model/tiptap-json.ts";
import { previewDoc, type RemovedBlockStatus } from "../model/translation-model.ts";
import { BodyLinkCard } from "./body-link-card.tsx";
import { BlockTools } from "./engine/block-tools.tsx";
import { deleteBlock as deleteBlockInDoc } from "./engine/block-transforms.ts";
import { type BodyHost, BodyHostProvider } from "./engine/body-host.tsx";
import { createEditorExtensions } from "./engine/extensions.ts";
import { pasteRules } from "./engine/paste-rules.ts";
import { useTranslationMarks } from "./engine/plugin-input.ts";
import { type PutSource, putSourceBlock } from "./engine/put-source-block.ts";
import { buildSlashItems } from "./engine/slash-items.ts";
import type { SourceMark } from "./engine/source-decorations.ts";
import type { SourcePlaceholders } from "./engine/source-placeholder.ts";
import { TableTools } from "./engine/table-tools.tsx";
import { UploadCard } from "./engine/upload-card.tsx";
import { type UploadTracker, useBodyUploads } from "./engine/use-body-uploads.ts";
import { type CursorBlock, useCursorBlock } from "./engine/use-cursor-block.ts";
import { escapeFromBody, useOutsidePress } from "./engine/use-dismiss.ts";
import { useFloatingTools } from "./engine/use-floating-tools.ts";
import { useOverwriteUndo } from "./engine/use-overwrite-undo.ts";
import { useSlashMenu } from "./engine/use-slash-menu.ts";
import { useWriteBelow } from "./engine/use-write-below.ts";
import { FormattingToolbar } from "./formatting-toolbar.tsx";
import { LinkTargetMark, pickLeafBlock, useLinkTarget } from "./link-target.tsx";
import { OrphanTools } from "./orphan-tools.tsx";
import { SlashMenu } from "./slash-menu.tsx";

export interface BodyEditorHandle {
	focusStart: () => void;
	undo: () => void;
	redo: () => void;
	deleteBlock: (blockId: string) => boolean;
	/** 원문 블록을 그대로 넣거나 번역 블록을 덮어쓰고, 그 번역 블록 `id`를 돌려준다. 덮어쓴 것을 되돌리면 `onUndone`을 부른다. */
	putSourceBlock: (input: PutSource, onUndone: () => void) => string | null;
}

/** 본문에서 되돌리거나 다시 실행할 것이 있는지. */
export interface BodyHistory {
	canUndo: boolean;
	canRedo: boolean;
}

export interface BodyEditorProps {
	/**
	 * 처음 보일 문서. 나중에 통째로 바꾸려면 `key`를 바꿔 새로 만든다. 그래야 되돌리기가 앞 문서로 넘어가지 않는다.
	 * 읽기 전용이면 되돌리기가 없어, 다른 문서(참조)를 주면 그 자리에서 바꿔 그린다(다시 읽은 원문).
	 */
	doc: Doc;
	readOnly?: boolean;
	handleRef?: RefObject<BodyEditorHandle | null>;
	onChange?: (next: Doc) => void;
	onHistoryChange?: (next: BodyHistory) => void;
	/** 커서가 다른 블록으로 옮겨 가거나 본문에서 초점이 떠날 때 알린다. */
	onCursorChange?: (next: CursorBlock | null) => void;
	/** 본문에 올리는 파일이 생기고 끝날 때마다 알린다. 편집기가 사라지면 남은 올리기도 그만둔다. */
	uploadTracker?: UploadTracker;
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
	/** 번역 블록 `id`마다, 비어 있는 동안 보일 원문 자리 표시. */
	placeholders?: SourcePlaceholders;
	/** 읽기 전용 원문 칸에서 블록 `id`마다의 확인 상태 · 강조. 블록에 `data-source-*`로 붙는다. */
	sourceMarks?: ReadonlyMap<string, SourceMark>;
}

/** 커서가 스크롤 칸 위 · 아래 끝에서 이만큼(px) 안쪽에 남게 스크롤한다. 위 48px은 떠 있는 모서리 막대가 덮으므로 그 8px 아래다. */
const CARET_ROOM = { top: 56, right: 0, bottom: 16, left: 0 };

/** 되돌리기 이력이 생기거나 비는 때만 알린다. */
function useHistoryReport(editor: Editor | null, onChange: BodyEditorProps["onHistoryChange"]) {
	useEffect(() => {
		if (!editor || !onChange) return;
		let last = "";
		const report = () => {
			const next = { canUndo: undoDepth(editor.state) > 0, canRedo: redoDepth(editor.state) > 0 };
			const key = `${next.canUndo},${next.canRedo}`;
			if (key === last) return;
			last = key;
			onChange(next);
		};
		report();
		editor.on("transaction", report);
		return () => {
			editor.off("transaction", report);
		};
	}, [editor, onChange]);
}

/** 읽기 전용이면 처음 그린 뒤 받은 다른 문서로 내용을 바꾼다. 고치는 편집기는 `key`로 새로 만든다(되돌리기 이력을 지킨다). */
function useReadOnlyDoc(editor: Editor | null, readOnly: boolean, doc: Doc) {
	const shown = useRef(doc);
	useEffect(() => {
		if (!editor || editor.isDestroyed || !readOnly || shown.current === doc) return;
		shown.current = doc;
		editor.commands.setContent(docToTiptap(doc), { emitUpdate: false });
	}, [editor, readOnly, doc]);
}

/** TipTap 기반 본문 리치 텍스트 편집기. 읽기 전용이면 같은 모습에서 고치는 것만 빠진다. */
export function BodyEditor({
	doc,
	readOnly = false,
	handleRef,
	onChange,
	onHistoryChange,
	onCursorChange,
	uploadTracker,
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
	sourceMarks,
}: BodyEditorProps) {
	const m = useMessages();
	const pick = usePickMedia();
	const host: BodyHost = {
		readOnly,
		pickMedia: ({ kind, ...request }) => pick({ imageOnly: kind === "image", ...request }),
	};
	const { uploads, start, retry, dismiss } = useBodyUploads(uploadTracker);
	const slashItems = useMemo(() => buildSlashItems(m.editor.slash.items), [m.editor.slash.items]);
	const slash = useSlashMenu(slashItems, host);

	const extensions = useMemo(() => createEditorExtensions(m), [m]);
	const pasting = useMemo(() => pasteRules(start), [start]);
	const content = useRef<TiptapDoc>(null);
	content.current ??= docToTiptap(doc);
	const swallowClickRef = useRef(false);

	const editor: Editor | null = useEditor({
		extensions,
		content: content.current,
		editable: !readOnly,
		editorProps: {
			...pasting,
			scrollThreshold: CARET_ROOM,
			scrollMargin: { top: CARET_ROOM.top, right: 5, bottom: CARET_ROOM.bottom, left: 5 },
			attributes: readOnly ? {} : { role: "textbox", "aria-multiline": "true", "aria-label": m.editor.body },
			handleKeyDown: (_view, event) => slash.handleKeyDown(editor, event) || escapeFromBody(editor, event),
		},
		onUpdate: ({ editor: instance, transaction }) => {
			if (transaction.docChanged) onChange?.(tiptapToDoc(instance.getJSON() as TiptapDoc));
		},
		onTransaction: ({ editor: instance, transaction }) => {
			if (!readOnly) slash.track(instance, transaction);
		},
	});

	useHistoryReport(editor, onHistoryChange);
	useCursorBlock(editor, onCursorChange);
	useTranslationMarks(editor, readOnly, removedBlocks, placeholders, sourceMarks);
	useReadOnlyDoc(editor, readOnly, doc);
	const onOverwriteUndone = useOverwriteUndo(editor);
	useImperativeHandle(
		handleRef,
		() => ({
			focusStart: () => editor?.commands.focus("start"),
			undo: () => editor?.chain().focus().undo().run(),
			redo: () => editor?.chain().focus().redo().run(),
			deleteBlock: (blockId: string) => {
				if (!editor) return false;
				let posFound: number | null = null;
				editor.state.doc.descendants((node, pos) => {
					if (posFound !== null) return false;
					if (node.attrs.blockId === blockId) {
						posFound = pos;
						return false;
					}
					return true;
				});
				if (posFound === null) return false;
				const targetPos = posFound;
				return editor.commands.command(({ tr }) => {
					deleteBlockInDoc(tr, targetPos);
					return true;
				});
			},
			putSourceBlock: (input: PutSource, onUndone: () => void) => {
				const put = editor ? putSourceBlock(editor, input) : null;
				if (put !== null && put === input.targetId) onOverwriteUndone(onUndone);
				return put;
			},
		}),
		[editor, onOverwriteUndone],
	);
	const { tool, close: closeTool } = useFloatingTools(editor, readOnly);
	useOutsidePress(editor?.view.dom ?? null, slash.command !== null, slash.close);
	useWriteBelow(editor, readOnly);
	const linkTarget = useLinkTarget(editor, linking && !readOnly, linkable);

	return (
		<BodyHostProvider value={host}>
			<div
				className="ma-editor-canvas relative"
				data-readonly={readOnly || undefined}
				data-linking={linking || undefined}
				data-link-hit={linkTarget ? "" : undefined}
				onMouseDownCapture={(event) => {
					if (!linking || !onPickBlock || event.button !== 0) return;
					const blockId = pickLeafBlock(event.target)?.getAttribute("data-block-id");
					if (!blockId) return;
					event.preventDefault();
					event.stopPropagation();
					// 누른 블록의 단추(체크박스 · 각주 번호 · 파일)가 이어지는 click에 반응하지 않게, 손을 뗀 뒤 click까지 삼킨다.
					swallowClickRef.current = true;
					const release = () =>
						setTimeout(() => {
							swallowClickRef.current = false;
						}, 0);
					window.addEventListener("mouseup", release, { once: true, capture: true });
					onPickBlock(blockId);
				}}
				onClickCapture={(event) => {
					if (!swallowClickRef.current) return;
					swallowClickRef.current = false;
					event.preventDefault();
					event.stopPropagation();
				}}
			>
				<EditorContent editor={editor} />
				{editor && !readOnly && !linking ? (
					<>
						<BlockTools editor={editor} onAdded={() => slash.openLine(editor)} />
						<TableTools editor={editor} />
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
				{editor && slash.command ? (
					<SlashMenu
						editor={editor}
						command={slash.command}
						items={slash.items}
						selectedIndex={slash.index}
						onHover={slash.setIndex}
						onSelect={(item) => slash.choose(editor, item)}
					/>
				) : null}
				{editor && tool?.kind === "bar" ? <FormattingToolbar editor={editor} onClose={closeTool} /> : null}
				{editor && tool?.kind === "link" ? (
					<BodyLinkCard key={tool.pos} editor={editor} pos={tool.pos} readOnly={readOnly} onClose={closeTool} />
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
		</BodyHostProvider>
	);
}

/** 원문 블록 하나의 읽기 전용 미리보기(`바뀜` 카드의 이전 · 현재 원문, `원문 삭제` 카드). 본문과 같은 렌더러로 그린다. */
export function SourceBlockPreview({ block }: { block: Block }) {
	const doc = useMemo(() => previewDoc(block), [block]);
	return <BodyEditor doc={doc} readOnly />;
}
