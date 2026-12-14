import "./editor.css";
import { Input } from "@monti-cms/ui";
import { EditorContent, useEditor } from "@tiptap/react";
import { type RefObject, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { Doc } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { docToTiptap, type TiptapDoc, tiptapToDoc } from "../model/doc-adapter.ts";
import { FormattingToolbar } from "./formatting-toolbar.tsx";
import { buildSlashItems, type SlashItem, SlashMenu } from "./slash-menu.tsx";
import { createEditorExtensions } from "./tiptap-extensions.ts";

export interface BodyEditorHandle {
	focusStart: () => void;
}

export interface BodyEditorProps {
	doc: Doc;
	/** 외부에서 문서를 교체할 때(불러오기·충돌·되돌리기)만 증가하는 버전. */
	docVersion: number;
	readOnly?: boolean;
	handleRef?: RefObject<BodyEditorHandle | null>;
	onChange: (next: Doc) => void;
}

interface FloatingPos {
	top: number;
	left: number;
}

interface SlashState {
	query: string;
	range: { from: number; to: number };
	pos: FloatingPos;
}

/** 현재 커서 위치에서 슬래시 메뉴(`/...`) 조건과 좌표를 찾는다. 화면 하단이 좁으면 위로 뒤집는다. */
function detectSlash(
	editor: NonNullable<ReturnType<typeof useEditor>>,
	container: HTMLElement | null,
): SlashState | null {
	const { selection } = editor.state;
	if (!selection.empty) return null;
	const { $from } = selection;
	if ($from.parent.type.name !== "paragraph") return null;
	const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
	if (!textBefore.startsWith("/") || /\s/.test(textBefore)) return null;
	const coords = editor.view.coordsAtPos(selection.from);
	const rect = container?.getBoundingClientRect();
	const menuHeight = 320;
	const spaceBelow = window.innerHeight - coords.bottom;
	const flipUp = spaceBelow < menuHeight + 16 && coords.top > menuHeight;
	const top = rect ? Math.max(0, flipUp ? coords.top - rect.top - menuHeight - 6 : coords.bottom - rect.top + 6) : 0;
	const left = rect ? Math.max(0, Math.min(coords.left - rect.left, Math.max(0, rect.width - 216))) : 0;
	return {
		query: textBefore.slice(1).toLowerCase(),
		range: { from: selection.from - textBefore.length, to: selection.from },
		pos: { top, left },
	};
}

/** 선택 영역 위(위 공간이 좁으면 아래) 인라인 서식 막대 좌표를 구한다. */
function detectSelectionToolbar(
	editor: NonNullable<ReturnType<typeof useEditor>>,
	container: HTMLElement | null,
): FloatingPos | null {
	const { selection } = editor.state;
	if (selection.empty || editor.isActive("codeBlock") || editor.isActive("montiRawBlock")) return null;
	const selectedText = editor.state.doc.textBetween(selection.from, selection.to, " ");
	if (selectedText.trim() === "") return null;
	const start = editor.view.coordsAtPos(selection.from);
	const end = editor.view.coordsAtPos(selection.to);
	const rect = container?.getBoundingClientRect();
	if (!rect) return { top: 0, left: 0 };
	const scrollViewport = container?.closest("[data-slot=scroll-area-viewport]");
	const visibleTop = scrollViewport ? scrollViewport.getBoundingClientRect().top : Math.max(0, rect.top);
	const aboveTop = start.top - rect.top - 48;
	const flipBelow = start.top - visibleTop < 56 || aboveTop < 0;
	const top = flipBelow ? end.bottom - rect.top + 8 : aboveTop;
	const left = Math.max(0, Math.min(start.left - rect.left, Math.max(0, rect.width - 360)));
	return { top, left };
}

/** TipTap 기반 본문 리치 텍스트 편집기(슬라이스 1). */
export function BodyEditor({ doc, docVersion, readOnly = false, handleRef, onChange }: BodyEditorProps) {
	const m = useMessages();
	const containerRef = useRef<HTMLDivElement>(null);
	const toolbarRef = useRef<HTMLDivElement>(null);
	const slashMenuRef = useRef<HTMLDivElement>(null);
	const onChangeRef = useRef(onChange);
	onChangeRef.current = onChange;
	const docRef = useRef(doc);
	docRef.current = doc;
	const syncingRef = useRef(false);
	const readyRef = useRef(false);

	const [toolbarPos, setToolbarPos] = useState<FloatingPos | null>(null);
	const [slash, setSlash] = useState<SlashState | null>(null);
	const [slashIndex, setSlashIndex] = useState(0);
	const [codeLang, setCodeLang] = useState<string | null>(null);

	const allSlashItems = useMemo(() => buildSlashItems(m.editor.slash.items), [m.editor.slash.items]);
	const filteredSlash = useMemo(() => {
		if (!slash) return [];
		if (slash.query === "") return allSlashItems;
		return allSlashItems.filter(
			(item) => item.label.toLowerCase().includes(slash.query) || item.keywords.includes(slash.query),
		);
	}, [allSlashItems, slash]);

	const slashRef = useRef<{ state: SlashState | null; items: SlashItem[]; index: number }>({
		state: null,
		items: [],
		index: 0,
	});
	slashRef.current = { state: slash, items: filteredSlash, index: slashIndex };

	const extensions = useMemo(() => createEditorExtensions(m.editor.bodyPlaceholder), [m.editor.bodyPlaceholder]);

	const editor = useEditor({
		extensions,
		content: docToTiptap(doc),
		editable: !readOnly,
		enableContentCheck: true,
		editorProps: {
			attributes: {
				role: "textbox",
				"aria-multiline": "true",
				"aria-label": m.editor.body,
			},
			handleKeyDown: (_view, event) => {
				if (event.isComposing || event.keyCode === 229) return false;
				const current = slashRef.current;
				if (!current.state) return false;
				if (event.key === "ArrowDown" && current.items.length > 0) {
					event.preventDefault();
					setSlashIndex((prev) => (prev + 1) % current.items.length);
					return true;
				}
				if (event.key === "ArrowUp" && current.items.length > 0) {
					event.preventDefault();
					setSlashIndex((prev) => (prev - 1 + current.items.length) % current.items.length);
					return true;
				}
				if (event.key === "Enter" && current.items.length > 0) {
					const chosen = current.items[current.index] ?? current.items[0];
					if (chosen && editor) {
						event.preventDefault();
						chosen.run(editor, current.state.range);
						setSlash(null);
						return true;
					}
				}
				if (event.key === "Escape") {
					event.preventDefault();
					setSlash(null);
					return true;
				}
				return false;
			},
		},
		onCreate: () => {
			readyRef.current = true;
		},
		onUpdate: ({ editor: instance, transaction }) => {
			if (!readyRef.current || syncingRef.current || !transaction.docChanged) return;
			const nextDoc = tiptapToDoc(instance.getJSON() as TiptapDoc);
			onChangeRef.current(nextDoc);
		},
		onSelectionUpdate: ({ editor: instance }) => {
			if (readOnly) {
				setToolbarPos(null);
				setSlash(null);
				setCodeLang(null);
				return;
			}
			const nextSlash = detectSlash(instance, containerRef.current);
			setSlash(nextSlash);
			if (nextSlash) setSlashIndex(0);
			setToolbarPos(nextSlash ? null : detectSelectionToolbar(instance, containerRef.current));
			setCodeLang(instance.isActive("codeBlock") ? String(instance.getAttributes("codeBlock").language ?? "") : null);
		},
	});

	useImperativeHandle(
		handleRef,
		() => ({
			focusStart: () => {
				editor?.commands.focus("start");
			},
		}),
		[editor],
	);

	// 캔버스 바깥 클릭 시 서식 막대와 슬래시 메뉴를 닫는다.
	useEffect(() => {
		if (!toolbarPos && !slash) return;
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as globalThis.Node | null;
			if (!target) return;
			if (toolbarRef.current?.contains(target)) return;
			if (slashMenuRef.current?.contains(target)) return;
			if (editor?.view.dom.contains(target)) return;
			setToolbarPos(null);
			setSlash(null);
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		return () => document.removeEventListener("pointerdown", onPointerDown, true);
	}, [toolbarPos, slash, editor]);

	useEffect(() => {
		if (!editor || docVersion === 0) return;
		syncingRef.current = true;
		try {
			editor.commands.setContent(docToTiptap(docRef.current), { emitUpdate: false });
		} finally {
			syncingRef.current = false;
		}
	}, [editor, docVersion]);

	useEffect(() => {
		if (!editor) return;
		editor.setEditable(!readOnly);
		if (readOnly) {
			setToolbarPos(null);
			setSlash(null);
			setCodeLang(null);
		}
	}, [editor, readOnly]);

	function handleSelectSlash(item: SlashItem) {
		if (!editor || !slash) return;
		item.run(editor, slash.range);
		setSlash(null);
	}

	return (
		<div ref={containerRef} className="ma-editor-canvas relative">
			{editor && toolbarPos && !readOnly ? (
				<FormattingToolbar
					editor={editor}
					top={toolbarPos.top}
					left={toolbarPos.left}
					toolbarRef={toolbarRef}
					onClose={() => setToolbarPos(null)}
				/>
			) : null}
			{slash && !readOnly ? (
				<SlashMenu
					items={filteredSlash}
					selectedIndex={slashIndex}
					top={slash.pos.top}
					left={slash.pos.left}
					menuRef={slashMenuRef}
					onSelect={handleSelectSlash}
				/>
			) : null}
			{editor && codeLang !== null && !readOnly ? (
				<div className="mb-2 flex items-center gap-2">
					<span className="text-ink-soft text-type-caption">{m.editor.codeLanguage}</span>
					<div className="w-36">
						<Input
							size="sm"
							value={codeLang}
							placeholder="ts"
							aria-label={m.editor.codeLanguage}
							onChange={(event) => {
								const next = event.target.value;
								setCodeLang(next);
								editor
									.chain()
									.updateAttributes("codeBlock", { language: next || null })
									.run();
							}}
						/>
					</div>
				</div>
			) : null}
			<EditorContent editor={editor} />
		</div>
	);
}
