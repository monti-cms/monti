import "./editor.css";
import { Input } from "@monti-cms/ui";
import { redoDepth, undoDepth } from "@tiptap/pm/history";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { type RefObject, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Doc } from "../../../data/types.ts";
import { usePickMedia } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { docToTiptap, tiptapToDoc } from "../model/doc-adapter.ts";
import type { TiptapDoc } from "../model/tiptap-json.ts";
import { type BodyHost, BodyHostProvider } from "./engine/body-host.tsx";
import { createEditorExtensions } from "./engine/extensions.ts";
import { detectSelectionToolbar, type FloatingPos } from "./engine/floating-position.ts";
import { pasteRules } from "./engine/paste-rules.ts";
import { TableTools } from "./engine/table-tools.tsx";
import { UploadCard } from "./engine/upload-card.tsx";
import { useBodyUploads } from "./engine/use-body-uploads.ts";
import { useSlashMenu } from "./engine/use-slash-menu.ts";
import { FormattingToolbar } from "./formatting-toolbar.tsx";
import { buildSlashItems, SlashMenu } from "./slash-menu.tsx";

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
}

/** 커서가 있는 코드 블록의 언어 칸. */
function CodeLanguageField({
	editor,
	value,
	onChange,
}: {
	editor: Editor;
	value: string;
	onChange: (v: string) => void;
}) {
	const m = useMessages();
	return (
		<div className="mb-2 flex items-center gap-2">
			<span className="text-ink-soft text-type-caption">{m.editor.codeLanguage}</span>
			<div className="w-36">
				<Input
					size="sm"
					value={value}
					placeholder="ts"
					aria-label={m.editor.codeLanguage}
					onChange={(event) => {
						const next = event.target.value;
						onChange(next);
						editor.commands.updateAttributes("codeBlock", { language: next || null });
					}}
				/>
			</div>
		</div>
	);
}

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

/** 바깥을 누르면 떠 있는 것을 닫는다. 본문과 떠 있는 판 안은 바깥이 아니다. */
function useOutsidePress(open: boolean, inside: readonly RefObject<HTMLElement | null>[], onPress: () => void) {
	const press = useRef(onPress);
	press.current = onPress;
	const places = useRef(inside);
	places.current = inside;
	useEffect(() => {
		if (!open) return;
		const onPointerDown = ({ target }: PointerEvent) => {
			const hit = places.current.some((place) => place.current?.contains(target as globalThis.Node | null));
			if (!hit) press.current();
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		return () => document.removeEventListener("pointerdown", onPointerDown, true);
	}, [open]);
}

/** TipTap 기반 본문 리치 텍스트 편집기. 읽기 전용이면 같은 모습에서 고치는 것만 빠진다. */
export function BodyEditor({ doc, readOnly = false, handleRef, onChange, onHistoryChange }: BodyEditorProps) {
	const m = useMessages();
	const containerRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLDivElement>(null);
	const toolbarRef = useRef<HTMLDivElement>(null);
	const slashMenuRef = useRef<HTMLDivElement>(null);
	const [toolbarPos, setToolbarPos] = useState<FloatingPos | null>(null);
	const [codeLang, setCodeLang] = useState<string | null>(null);

	const pick = usePickMedia();
	const host: BodyHost = {
		readOnly,
		pickMedia: (kind, onPick) =>
			pick({ imageOnly: kind === "image", onPick: ([item]) => (item ? onPick(item) : undefined) }),
	};
	const { uploads, start, retry } = useBodyUploads();
	const slashItems = useMemo(() => buildSlashItems(m.editor.slash.items), [m.editor.slash.items]);
	const menu = useSlashMenu(slashItems, containerRef, host);

	const extensions = useMemo(() => createEditorExtensions(m), [m]);
	const pasting = useMemo(() => pasteRules(start), [start]);
	const content = useRef<TiptapDoc>(null);
	content.current ??= docToTiptap(doc);

	const editor: Editor | null = useEditor({
		extensions,
		content: content.current,
		editable: !readOnly,
		enableContentCheck: true,
		editorProps: {
			...pasting,
			attributes: readOnly ? {} : { role: "textbox", "aria-multiline": "true", "aria-label": m.editor.body },
			handleKeyDown: (_view, event) => menu.handleKeyDown(editor, event),
		},
		onUpdate: ({ editor: instance, transaction }) => {
			if (transaction.docChanged) onChange?.(tiptapToDoc(instance.getJSON() as TiptapDoc));
		},
		onSelectionUpdate: ({ editor: instance }) => {
			if (readOnly) return;
			const slashOpen = menu.track(instance);
			setToolbarPos(slashOpen ? null : detectSelectionToolbar(instance, containerRef.current));
			setCodeLang(instance.isActive("codeBlock") ? String(instance.getAttributes("codeBlock").language ?? "") : null);
		},
	});

	useHistoryReport(editor, onHistoryChange);
	useImperativeHandle(
		handleRef,
		() => ({
			focusStart: () => editor?.commands.focus("start"),
			undo: () => editor?.chain().focus().undo().run(),
			redo: () => editor?.chain().focus().redo().run(),
		}),
		[editor],
	);
	useOutsidePress(toolbarPos !== null || menu.slash !== null, [toolbarRef, slashMenuRef, canvasRef], () => {
		setToolbarPos(null);
		menu.close();
	});

	return (
		<BodyHostProvider value={host}>
			<div ref={containerRef} className="ma-editor-canvas relative" data-readonly={readOnly || undefined}>
				{editor && toolbarPos ? (
					<FormattingToolbar
						editor={editor}
						top={toolbarPos.top}
						left={toolbarPos.left}
						toolbarRef={toolbarRef}
						onClose={() => setToolbarPos(null)}
					/>
				) : null}
				{editor && menu.slash ? (
					<SlashMenu
						items={menu.items}
						selectedIndex={menu.index}
						top={menu.slash.pos.top}
						left={menu.slash.pos.left}
						menuRef={slashMenuRef}
						onSelect={(item) => menu.choose(editor, item)}
					/>
				) : null}
				{editor && codeLang !== null ? (
					<CodeLanguageField editor={editor} value={codeLang} onChange={setCodeLang} />
				) : null}
				<div ref={canvasRef}>
					<EditorContent editor={editor} />
				</div>
				{editor && !readOnly ? <TableTools editor={editor} /> : null}
				{uploads.map((upload) =>
					createPortal(
						<UploadCard upload={upload} onRetry={() => editor && retry(editor.view, upload)} />,
						upload.dom,
						upload.id,
					),
				)}
			</div>
		</BodyHostProvider>
	);
}
