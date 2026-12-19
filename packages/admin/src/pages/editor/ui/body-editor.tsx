import "./editor.css";
import { redoDepth, undoDepth } from "@tiptap/pm/history";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { type RefObject, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import type { Doc } from "../../../data/types.ts";
import { usePickMedia } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { docToTiptap, tiptapToDoc } from "../model/doc-adapter.ts";
import type { TiptapDoc } from "../model/tiptap-json.ts";
import { BodyLinkCard } from "./body-link-card.tsx";
import { BlockTools } from "./engine/block-tools.tsx";
import { type BodyHost, BodyHostProvider } from "./engine/body-host.tsx";
import { createEditorExtensions } from "./engine/extensions.ts";
import { pasteRules } from "./engine/paste-rules.ts";
import { buildSlashItems } from "./engine/slash-items.ts";
import { TableTools } from "./engine/table-tools.tsx";
import { UploadCard } from "./engine/upload-card.tsx";
import { type UploadTracker, useBodyUploads } from "./engine/use-body-uploads.ts";
import { type CursorBlock, useCursorBlock } from "./engine/use-cursor-block.ts";
import { escapeFromBody, useOutsidePress } from "./engine/use-dismiss.ts";
import { useFloatingTools } from "./engine/use-floating-tools.ts";
import { useSlashMenu } from "./engine/use-slash-menu.ts";
import { useWriteBelow } from "./engine/use-write-below.ts";
import { FormattingToolbar } from "./formatting-toolbar.tsx";
import { SlashMenu } from "./slash-menu.tsx";

export interface BodyEditorHandle {
	focusStart: () => void;
	undo: () => void;
	redo: () => void;
}

/** 본문에서 되돌리거나 다시 실행할 것이 있는지. */
export interface BodyHistory {
	canUndo: boolean;
	canRedo: boolean;
}

export interface BodyEditorProps {
	/** 처음 보일 문서. 나중에 통째로 바꾸려면 `key`를 바꿔 새로 만든다. 그래야 되돌리기가 앞 문서로 넘어가지 않는다. */
	doc: Doc;
	readOnly?: boolean;
	handleRef?: RefObject<BodyEditorHandle | null>;
	onChange?: (next: Doc) => void;
	onHistoryChange?: (next: BodyHistory) => void;
	/** 커서가 다른 블록으로 옮겨 가거나 본문에서 초점이 떠날 때 알린다. */
	onCursorChange?: (next: CursorBlock | null) => void;
	/** 본문에 올리는 파일이 생기고 끝날 때마다 알린다. 편집기가 사라지면 남은 올리기도 그만둔다. */
	uploadTracker?: UploadTracker;
	/** 원문 칸과 행 높이를 맞추는 동안 참. 최상위 블록의 margin-collapse를 막아 여백이 정확히 먹는다. */
	aligned?: boolean;
}

/** 커서가 스크롤 칸 아래 끝에서 이만큼(px) 안쪽에 남게 스크롤한다. 쓰고 있는 줄이 흐려진 끝(32px)에 가리지 않는다. */
const CARET_ROOM = { top: 0, right: 0, bottom: 40, left: 0 };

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

/** TipTap 기반 본문 리치 텍스트 편집기. 읽기 전용이면 같은 모습에서 고치는 것만 빠진다. */
export function BodyEditor({
	doc,
	readOnly = false,
	handleRef,
	onChange,
	onHistoryChange,
	onCursorChange,
	uploadTracker,
	aligned = false,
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

	const editor: Editor | null = useEditor({
		extensions,
		content: content.current,
		editable: !readOnly,
		editorProps: {
			...pasting,
			scrollThreshold: CARET_ROOM,
			scrollMargin: { top: 5, right: 5, bottom: CARET_ROOM.bottom, left: 5 },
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
	useImperativeHandle(
		handleRef,
		() => ({
			focusStart: () => editor?.commands.focus("start"),
			undo: () => editor?.chain().focus().undo().run(),
			redo: () => editor?.chain().focus().redo().run(),
		}),
		[editor],
	);
	const { tool, close: closeTool } = useFloatingTools(editor, readOnly);
	useOutsidePress(editor?.view.dom ?? null, slash.command !== null, slash.close);
	useWriteBelow(editor, readOnly);

	return (
		<BodyHostProvider value={host}>
			<div
				className="ma-editor-canvas relative"
				data-readonly={readOnly || undefined}
				data-aligned={aligned || undefined}
			>
				<EditorContent editor={editor} />
				{editor && !readOnly ? (
					<>
						<BlockTools editor={editor} onAdded={() => slash.openLine(editor)} />
						<TableTools editor={editor} />
					</>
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
