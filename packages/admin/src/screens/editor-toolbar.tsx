import type { Block } from "@monti-cms/core";
import { AiMark, Button, Icon, Input, Menu, MenuItem } from "@monti-cms/shared-ui";
import { ToggleButton, Tooltip } from "@monti-cms/ui";
import { Bold, Check, ChevronDown, Code, Italic, Link2, Strikethrough, Underline, Unlink } from "lucide-react";
import { Fragment, type KeyboardEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { useMessages } from "../i18n/i18n.tsx";
import { usePref } from "../settings/prefs.ts";
import { FORMAT_TOOL_IDS, type FormatToolId, resolveTools } from "./editor-tools.ts";

type Inline = NonNullable<Block["content"]>[number];
type TextInline = Extract<Inline, { type: "text" }>;
type Mark = NonNullable<TextInline["marks"]>[number];

// 본문에서 글자를 드래그해 고르면 선택 위에 뜨는 플로팅 서식 막대(`본문 ∨ | B I U S </> | 링크 | AI`).
// Monti `Doc`의 `Inline`/`Mark`를 직접 다루므로 굵게·기울임·밑줄·취소선·코드·링크와 본문/제목 바꾸기가 실제 문서 데이터에 바로 남는다.

export type BlockKind = "paragraph" | "h1" | "h2" | "h3" | "h4";

const BLOCK_KINDS: readonly BlockKind[] = ["paragraph", "h1", "h2", "h3", "h4"];

const SAFE_LINK = /^(?:https?:|mailto:|#|\/(?![/\\]))/i;

/** 블록의 종류(`paragraph` · `h1`–`h4`). */
export function blockKindOf(block: Block): BlockKind {
	if (block.type === "heading") {
		const level = Number(block.attrs?.level ?? 2);
		if (level === 1 || level === 2 || level === 3 || level === 4) return `h${level}`;
		return "h2";
	}
	return "paragraph";
}

/** 블록을 본문이나 제목 1–4로 바꾼다. */
export function withBlockKind(block: Block, kind: BlockKind): Block {
	if (kind === "paragraph") {
		const { level: _level, ...rest } = block.attrs ?? {};
		return {
			...block,
			type: "paragraph",
			attrs: Object.keys(rest).length === 0 ? undefined : rest,
		};
	}
	const level = Number(kind.slice(1));
	return { ...block, type: "heading", attrs: { ...block.attrs, level } };
}

function markKey(marks: readonly Mark[] | undefined): string {
	if (!marks || marks.length === 0) return "";
	return [...marks]
		.sort((a, b) => a.type.localeCompare(b.type))
		.map((mark) => (mark.type === "link" ? `link:${String(mark.href ?? "")}` : mark.type))
		.join("|");
}

function mergeInlines(inlines: readonly Inline[]): Inline[] {
	const result: Inline[] = [];
	for (const node of inlines) {
		if (node.type === "text" && node.text === "") continue;
		const prev = result[result.length - 1];
		if (node.type === "text" && prev?.type === "text" && markKey(prev.marks) === markKey(node.marks)) {
			result[result.length - 1] = { ...prev, text: prev.text + node.text };
		} else {
			result.push(node);
		}
	}
	return result;
}

/** `[start, end)` 구간에 들어 있는 마크 목록과 링크 주소를 읽는다. */
export function activeMarksInRange(
	content: readonly Inline[] | undefined,
	start: number,
	end: number,
): { types: Set<string>; href: string } {
	const types = new Set<string>();
	let href = "";
	if (!content || end <= start) return { types, href };

	const counts = new Map<string, number>();
	let covered = 0;
	let pos = 0;
	for (const node of content) {
		if (node.type !== "text") continue;
		const nodeEnd = pos + node.text.length;
		const overlap = Math.min(end, nodeEnd) - Math.max(start, pos);
		if (overlap > 0) {
			covered += overlap;
			for (const mark of node.marks ?? []) {
				counts.set(mark.type, (counts.get(mark.type) ?? 0) + overlap);
				if (mark.type === "link" && typeof mark.href === "string" && href === "") href = mark.href;
			}
		}
		pos = nodeEnd;
	}
	if (covered > 0) {
		for (const [type, count] of counts) {
			if (count === covered) types.add(type);
		}
	}
	return { types, href };
}

/** `[start, end)` 구간의 글자에 마크를 켜거나 끈다. `mode`가 `"remove"`면 끄기만, `"set"`이면 켜기만 한다. */
export function toggleInlineMark(
	content: readonly Inline[] | undefined,
	start: number,
	end: number,
	mark: Mark,
	mode: "toggle" | "set" | "remove" = "toggle",
): Inline[] {
	const source = content ?? [];
	if (end <= start) return [...source];
	const active = activeMarksInRange(source, start, end).types.has(mark.type);
	const shouldAdd = mode === "set" ? true : mode === "remove" ? false : !active;

	const out: Inline[] = [];
	let pos = 0;
	for (const node of source) {
		if (node.type !== "text") {
			out.push(node);
			continue;
		}
		const len = node.text.length;
		const nodeStart = pos;
		const nodeEnd = pos + len;
		pos = nodeEnd;

		if (nodeEnd <= start || nodeStart >= end) {
			out.push(node);
			continue;
		}

		const cutStart = Math.max(0, start - nodeStart);
		const cutEnd = Math.min(len, end - nodeStart);
		const before = node.text.slice(0, cutStart);
		const middle = node.text.slice(cutStart, cutEnd);
		const after = node.text.slice(cutEnd);
		const baseMarks = node.marks ?? [];
		const nextMarks = shouldAdd
			? [...baseMarks.filter((item) => item.type !== mark.type), mark]
			: baseMarks.filter((item) => item.type !== mark.type);

		if (before)
			out.push(
				baseMarks.length > 0 ? { type: "text", text: before, marks: baseMarks } : { type: "text", text: before },
			);
		if (middle)
			out.push(
				nextMarks.length > 0 ? { type: "text", text: middle, marks: nextMarks } : { type: "text", text: middle },
			);
		if (after)
			out.push(baseMarks.length > 0 ? { type: "text", text: after, marks: baseMarks } : { type: "text", text: after });
	}
	return mergeInlines(out);
}

/** 편집한 DOM 요소 안의 글자와 서식 태그(`strong` · `em` · `u` · `s` · `code` · `a`)를 Monti `Inline[]`로 되돌린다. */
export function domToInlines(root: Node): Inline[] {
	const out: Inline[] = [];
	const walk = (node: Node, marks: readonly Mark[]) => {
		if (node.nodeType === Node.TEXT_NODE) {
			const text = node.textContent ?? "";
			if (text) out.push(marks.length > 0 ? { type: "text", text, marks: [...marks] } : { type: "text", text });
			return;
		}
		if (node.nodeType !== Node.ELEMENT_NODE) return;
		const el = node as HTMLElement;
		const tag = el.tagName.toLowerCase();
		if (tag === "br") {
			out.push({ type: "hardBreak" });
			return;
		}
		let nextMarks = marks;
		if (tag === "strong" || tag === "b") nextMarks = [...marks, { type: "bold" }];
		else if (tag === "em" || tag === "i") nextMarks = [...marks, { type: "italic" }];
		else if (tag === "u") nextMarks = [...marks, { type: "underline" }];
		else if (tag === "s" || tag === "del" || tag === "strike") nextMarks = [...marks, { type: "strike" }];
		else if (tag === "code") nextMarks = [...marks, { type: "code" }];
		else if (tag === "a") {
			const href = el.getAttribute("href") ?? "";
			if (SAFE_LINK.test(href)) nextMarks = [...marks, { type: "link", href }];
		}
		for (const child of el.childNodes) walk(child, nextMarks);
	};
	for (const child of root.childNodes) walk(child, []);
	return mergeInlines(out);
}

/** 다시 그린 뒤에도 선택 구간을 그대로 되살려 연속으로 서식을 누를 수 있게 한다. */
function restoreBlockSelection(blockEl: HTMLElement | null, start: number, end: number) {
	if (!blockEl) return;
	const sel = window.getSelection();
	if (!sel) return;
	const walker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT);
	let offset = 0;
	let startNode: Text | null = null;
	let startOffset = 0;
	let endNode: Text | null = null;
	let endOffset = 0;
	while (walker.nextNode()) {
		const textNode = walker.currentNode as Text;
		const len = textNode.data.length;
		if (!startNode && offset + len >= start) {
			startNode = textNode;
			startOffset = Math.max(0, start - offset);
		}
		if (!endNode && offset + len >= end) {
			endNode = textNode;
			endOffset = Math.max(0, end - offset);
			break;
		}
		offset += len;
	}
	if (!startNode || !endNode) return;
	const range = document.createRange();
	range.setStart(startNode, startOffset);
	range.setEnd(endNode, endOffset);
	sel.removeAllRanges();
	sel.addRange(range);
}

interface TextSelection {
	blockId: string;
	start: number;
	end: number;
	text: string;
	x: number;
	y: number;
	below: boolean;
}

export interface FloatingFormatBarProps {
	containerRef: RefObject<HTMLElement | null>;
	blocks: readonly Block[];
	onChangeBlock: (blockId: string, updater: (block: Block) => Block) => void;
	onAskAi: (selectedText: string) => void;
}

const TOOLBAR_HALF_W = 168;

export function FloatingFormatBar({ containerRef, blocks, onChangeBlock, onAskAi }: FloatingFormatBarProps) {
	const m = useMessages();
	const t = m.editor.toolbar;
	const [editorTools] = usePref("editorTools");
	const barRef = useRef<HTMLDivElement>(null);
	const [selection, setSelection] = useState<TextSelection | null>(null);
	const [linkMode, setLinkMode] = useState(false);
	const [linkUrl, setLinkUrl] = useState("");
	const linkInputRef = useRef<HTMLInputElement>(null);

	const readSelection = useCallback(() => {
		const container = containerRef.current;
		if (!container) return;
		const sel = window.getSelection();
		if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
			setSelection(null);
			setLinkMode(false);
			return;
		}
		const range = sel.getRangeAt(0);
		if (!container.contains(range.commonAncestorContainer)) {
			setSelection(null);
			setLinkMode(false);
			return;
		}
		const anchorEl =
			range.startContainer.nodeType === Node.ELEMENT_NODE
				? (range.startContainer as HTMLElement)
				: range.startContainer.parentElement;
		const focusEl =
			range.endContainer.nodeType === Node.ELEMENT_NODE
				? (range.endContainer as HTMLElement)
				: range.endContainer.parentElement;
		const startBlock = anchorEl?.closest<HTMLElement>("[data-block-id]");
		const endBlock = focusEl?.closest<HTMLElement>("[data-block-id]");
		const blockId = startBlock?.dataset.blockId;
		if (!startBlock || !endBlock || startBlock !== endBlock || !blockId) {
			setSelection(null);
			setLinkMode(false);
			return;
		}
		const text = sel.toString();
		if (text.trim() === "") {
			setSelection(null);
			setLinkMode(false);
			return;
		}
		const preStart = document.createRange();
		preStart.selectNodeContents(startBlock);
		preStart.setEnd(range.startContainer, range.startOffset);
		const start = preStart.toString().length;
		const preEnd = document.createRange();
		preEnd.selectNodeContents(startBlock);
		preEnd.setEnd(range.endContainer, range.endOffset);
		const end = preEnd.toString().length;
		if (end <= start) {
			setSelection(null);
			return;
		}
		const rect = range.getBoundingClientRect();
		if (rect.width === 0 && rect.height === 0) return;
		const centerX = Math.max(
			TOOLBAR_HALF_W + 12,
			Math.min(window.innerWidth - TOOLBAR_HALF_W - 12, rect.left + rect.width / 2),
		);
		const below = rect.top < 76;
		setSelection({
			blockId,
			start,
			end,
			text,
			x: centerX,
			y: below ? rect.bottom + 8 : rect.top - 8,
			below,
		});
	}, [containerRef]);

	useEffect(() => {
		const onSelectionChange = () => {
			if (linkMode && document.activeElement === linkInputRef.current) return;
			readSelection();
		};
		document.addEventListener("selectionchange", onSelectionChange);
		window.addEventListener("scroll", onSelectionChange, true);
		window.addEventListener("resize", onSelectionChange);
		return () => {
			document.removeEventListener("selectionchange", onSelectionChange);
			window.removeEventListener("scroll", onSelectionChange, true);
			window.removeEventListener("resize", onSelectionChange);
		};
	}, [readSelection, linkMode]);

	const activeBlock = selection ? blocks.find((item) => item.id === selection.blockId) : undefined;
	const activeMarks =
		selection && activeBlock
			? activeMarksInRange(activeBlock.content, selection.start, selection.end)
			: { types: new Set<string>(), href: "" };
	const blockKind: BlockKind = activeBlock ? blockKindOf(activeBlock) : "paragraph";

	const applyMark = useCallback(
		(mark: Mark, mode: "toggle" | "set" | "remove" = "toggle") => {
			if (!selection) return;
			const { blockId, start, end } = selection;
			onChangeBlock(blockId, (block) => ({
				...block,
				content: toggleInlineMark(block.content, start, end, mark, mode),
			}));
			requestAnimationFrame(() => {
				const el = containerRef.current?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(blockId)}"]`) ?? null;
				restoreBlockSelection(el, start, end);
			});
		},
		[selection, onChangeBlock, containerRef],
	);

	const openLink = useCallback(() => {
		setLinkUrl(activeMarks.href);
		setLinkMode(true);
		requestAnimationFrame(() => linkInputRef.current?.focus());
	}, [activeMarks.href]);

	const submitLink = () => {
		const trimmed = linkUrl.trim();
		if (trimmed === "") {
			applyMark({ type: "link" }, "remove");
			setLinkMode(false);
			return;
		}
		const href = SAFE_LINK.test(trimmed) ? trimmed : `https://${trimmed}`;
		applyMark({ type: "link", href }, "set");
		setLinkMode(false);
	};

	const onLinkKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Enter") {
			event.preventDefault();
			submitLink();
		} else if (event.key === "Escape") {
			event.preventDefault();
			setLinkMode(false);
		}
	};

	// 글자가 골라져 있을 때 표준 단축키(⌘B · ⌘I · ⌘U · ⌘⇧X · ⌘E · ⌘K · ⌘J)도 함께 받는다.
	useEffect(() => {
		if (!selection) return;
		const onKeyDown = (event: globalThis.KeyboardEvent) => {
			if (linkMode) return;
			if (!(event.metaKey || event.ctrlKey)) return;
			const key = event.key.toLowerCase();
			if (key === "b") {
				event.preventDefault();
				applyMark({ type: "bold" });
			} else if (key === "i") {
				event.preventDefault();
				applyMark({ type: "italic" });
			} else if (key === "u") {
				event.preventDefault();
				applyMark({ type: "underline" });
			} else if (key === "e") {
				event.preventDefault();
				applyMark({ type: "code" });
			} else if (key === "x" && event.shiftKey) {
				event.preventDefault();
				applyMark({ type: "strike" });
			} else if (key === "k") {
				event.preventDefault();
				openLink();
			} else if (key === "j") {
				event.preventDefault();
				onAskAi(selection.text);
				setSelection(null);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [selection, linkMode, applyMark, openLink, onAskAi]);

	const { visible: visibleTools } = resolveTools(FORMAT_TOOL_IDS, editorTools.formatBar);
	if (!selection || !activeBlock || visibleTools.length === 0) return null;

	const kindLabel = (kind: BlockKind) => (kind === "paragraph" ? t.paragraph : t.heading(Number(kind.slice(1))));
	const keepSelection = (event: React.MouseEvent) => {
		if (!linkMode) event.preventDefault();
	};

	const markMeta: Record<
		Exclude<FormatToolId, "block" | "link" | "ai">,
		{ label: string; shortcut: string; icon: typeof Bold }
	> = {
		bold: { label: t.bold, shortcut: "⌘B", icon: Bold },
		italic: { label: t.italic, shortcut: "⌘I", icon: Italic },
		underline: { label: t.underline, shortcut: "⌘U", icon: Underline },
		strike: { label: t.strike, shortcut: "⌘⇧X", icon: Strikethrough },
		code: { label: t.code, shortcut: "⌘E", icon: Code },
	};

	const toolGroup = (id: FormatToolId) => (id === "block" ? 0 : id === "link" ? 2 : id === "ai" ? 3 : 1);

	const renderTool = (id: FormatToolId) => {
		if (id === "block") {
			return (
				<Menu
					trigger={
						<Button variant="quiet" size="sm">
							{kindLabel(blockKind)}
							<Icon icon={ChevronDown} size="sm" />
						</Button>
					}
				>
					{BLOCK_KINDS.map((kind) => (
						<MenuItem
							key={kind}
							onClick={() => {
								const { blockId, start, end } = selection;
								onChangeBlock(blockId, (block) => withBlockKind(block, kind));
								requestAnimationFrame(() => {
									const el =
										containerRef.current?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(blockId)}"]`) ??
										null;
									restoreBlockSelection(el, start, end);
								});
							}}
						>
							{blockKind === kind ? <Icon icon={Check} size="sm" /> : <span className="size-3.5" />}
							{kindLabel(kind)}
						</MenuItem>
					))}
				</Menu>
			);
		}
		if (id === "link") {
			return (
				<Tooltip label={`${t.link} (⌘K)`}>
					<ToggleButton
						size="sm"
						iconOnly
						aria-label={t.link}
						pressed={activeMarks.types.has("link")}
						onClick={openLink}
					>
						<Icon icon={Link2} size="sm" />
					</ToggleButton>
				</Tooltip>
			);
		}
		if (id === "ai") {
			return (
				<Tooltip label={`${t.ai} (⌘J)`}>
					<Button
						variant="quiet"
						size="sm"
						onClick={() => {
							onAskAi(selection.text);
							setSelection(null);
						}}
					>
						<AiMark />
						{t.ai}
					</Button>
				</Tooltip>
			);
		}
		const item = markMeta[id];
		return (
			<Tooltip label={`${item.label} (${item.shortcut})`}>
				<ToggleButton
					size="sm"
					iconOnly
					aria-label={item.label}
					pressed={activeMarks.types.has(id)}
					onClick={() => applyMark({ type: id })}
				>
					<Icon icon={item.icon} size="sm" />
				</ToggleButton>
			</Tooltip>
		);
	};

	return (
		<div
			ref={barRef}
			role="toolbar"
			aria-label={t.label}
			data-slot="editor-format-bar"
			data-monti-level="2"
			onMouseDown={keepSelection}
			style={{
				left: `${selection.x}px`,
				top: `${selection.y}px`,
				transform: selection.below ? "translate(-50%, 0)" : "translate(-50%, -100%)",
			}}
			className="fixed z-40 flex items-center gap-0.5 rounded-lg border border-border bg-surface-2 p-1 shadow-2"
		>
			{linkMode ? (
				<div className="flex items-center gap-1 ps-1">
					<div className="w-52">
						<Input
							ref={linkInputRef}
							size="sm"
							value={linkUrl}
							placeholder={t.linkPlaceholder}
							aria-label={t.link}
							onChange={(event) => setLinkUrl(event.target.value)}
							onKeyDown={onLinkKeyDown}
						/>
					</div>
					<Button variant="primary" size="sm" onClick={submitLink}>
						{t.linkApply}
					</Button>
					{activeMarks.types.has("link") ? (
						<Tooltip label={t.linkRemove}>
							<Button
								variant="quiet"
								size="sm"
								iconOnly
								aria-label={t.linkRemove}
								onClick={() => {
									applyMark({ type: "link" }, "remove");
									setLinkMode(false);
								}}
							>
								<Icon icon={Unlink} size="sm" />
							</Button>
						</Tooltip>
					) : null}
				</div>
			) : (
				visibleTools.map((id, index) => {
					const prev = visibleTools[index - 1];
					const needsDivider = prev !== undefined && toolGroup(prev) !== toolGroup(id);
					return (
						<Fragment key={id}>
							{needsDivider ? <span aria-hidden="true" className="mx-1 h-4 w-px bg-divider" /> : null}
							{renderTool(id)}
						</Fragment>
					);
				})
			)}
		</div>
	);
}
