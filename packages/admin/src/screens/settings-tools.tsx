import { AiMark, Button, Card, Icon, SegmentedControl } from "@monti-cms/ui";
import {
	ArrowDown,
	ArrowUp,
	Bold,
	ChevronDown,
	Code,
	Code2,
	Eye,
	EyeOff,
	Heading1,
	Heading2,
	Heading3,
	Image,
	Italic,
	Link2,
	List,
	ListOrdered,
	Minus,
	Pilcrow,
	Quote,
	RotateCcw,
	Strikethrough,
	Underline,
} from "lucide-react";
import { useState } from "react";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import { BLOCK_TOOL_IDS, type BlockToolId, FORMAT_TOOL_IDS, type FormatToolId, resolveTools } from "./editor-tools.ts";

// 설정 → 관리자 탭의 편집기 도구 커스터마이저(`settings-toolbar.png`).
// `editorTools` 개인 설정(`localStorage`)을 직접 바꾸므로 에디터의 서식 막대와 `/` 블록 메뉴에 즉시 반영된다.

const FORMAT_ICONS: Record<FormatToolId, typeof Bold | null> = {
	block: Pilcrow,
	bold: Bold,
	italic: Italic,
	underline: Underline,
	strike: Strikethrough,
	code: Code,
	link: Link2,
	ai: null,
};

const FORMAT_SHORTCUTS: Partial<Record<FormatToolId, string>> = {
	bold: "⌘B",
	italic: "⌘I",
	underline: "⌘U",
	strike: "⌘⇧X",
	code: "⌘E",
	link: "⌘K",
	ai: "⌘J",
};

const BLOCK_ICONS: Record<BlockToolId, typeof Pilcrow> = {
	paragraph: Pilcrow,
	h1: Heading1,
	h2: Heading2,
	h3: Heading3,
	bulletList: List,
	orderedList: ListOrdered,
	quote: Quote,
	codeBlock: Code2,
	divider: Minus,
	image: Image,
};

function moveAt<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
	const next = index + delta;
	if (next < 0 || next >= items.length) return [...items];
	const copy = [...items];
	const [item] = copy.splice(index, 1);
	if (item !== undefined) copy.splice(next, 0, item);
	return copy;
}

export function EditorToolsCustomizer() {
	const m = useMessages();
	const a = m.settings.admin;
	const [editorTools, setEditorTools] = usePref("editorTools");
	const [tab, setTab] = useState<"formatBar" | "blockMenu">("formatBar");

	const formatLabels: Record<FormatToolId, string> = {
		block: m.editor.toolbar.paragraph,
		bold: m.editor.toolbar.bold,
		italic: m.editor.toolbar.italic,
		underline: m.editor.toolbar.underline,
		strike: m.editor.toolbar.strike,
		code: m.editor.toolbar.code,
		link: m.editor.toolbar.link,
		ai: m.editor.toolbar.ai,
	};

	const isFormat = tab === "formatBar";
	const defaults = isFormat ? FORMAT_TOOL_IDS : BLOCK_TOOL_IDS;
	const current = editorTools[tab];
	const { ordered, hidden, visible } = resolveTools(defaults, current);
	const customized = current.order.length > 0 || current.hidden.length > 0;

	const saveTab = (next: { order: string[]; hidden: string[] }) => setEditorTools({ ...editorTools, [tab]: next });

	const toggleHidden = (id: string) => {
		const next = new Set(hidden);
		if (next.has(id as never)) next.delete(id as never);
		else next.add(id as never);
		saveTab({ order: [...ordered], hidden: [...next] });
	};

	const shift = (index: number, delta: -1 | 1) => {
		saveTab({ order: moveAt(ordered, index, delta), hidden: [...hidden] });
	};

	const labelOf = (id: string) =>
		isFormat ? formatLabels[id as FormatToolId] : m.editor.slash.items[id as BlockToolId];

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<SegmentedControl
					aria-label={a.toolsTitle}
					value={tab}
					onValueChange={(next) => setTab(next === "blockMenu" ? "blockMenu" : "formatBar")}
					options={[
						{ value: "formatBar", label: a.formatBarTab },
						{ value: "blockMenu", label: a.blockMenuTab },
					]}
				/>
				{customized ? (
					<Button variant="quiet" size="sm" onClick={() => saveTab({ order: [], hidden: [] })}>
						<Icon icon={RotateCcw} size="sm" />
						{a.resetTools}
					</Button>
				) : null}
			</div>

			<div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
				<Card level={1}>
					<div className="flex flex-col gap-1 p-3">
						<span className="px-2 pb-1 text-label text-type-caption">{a.visibleCount(visible.length)}</span>
						{ordered.map((id, index) => {
							const isHidden = hidden.has(id as never);
							const label = labelOf(id);
							const Glyph = isFormat ? FORMAT_ICONS[id as FormatToolId] : BLOCK_ICONS[id as BlockToolId];
							const shortcut = isFormat ? FORMAT_SHORTCUTS[id as FormatToolId] : undefined;
							return (
								<div
									key={id}
									data-hidden={isHidden || undefined}
									className="flex h-8 items-center gap-2 rounded-sm px-2 text-ink text-type-menu hover:bg-hover data-hidden:text-muted"
								>
									<span className="flex size-4 items-center justify-center text-label">
										{Glyph ? <Icon icon={Glyph} size="sm" /> : <AiMark />}
									</span>
									<span className="flex-1 truncate">{label}</span>
									{shortcut ? <span className="font-mono text-muted text-type-caption">{shortcut}</span> : null}
									<Button
										variant="quiet"
										size="sm"
										iconOnly
										aria-label={m.list.moveColumnUp(label)}
										disabled={index === 0}
										onClick={() => shift(index, -1)}
									>
										<Icon icon={ArrowUp} size="sm" />
									</Button>
									<Button
										variant="quiet"
										size="sm"
										iconOnly
										aria-label={m.list.moveColumnDown(label)}
										disabled={index === ordered.length - 1}
										onClick={() => shift(index, 1)}
									>
										<Icon icon={ArrowDown} size="sm" />
									</Button>
									<Button
										variant="quiet"
										size="sm"
										iconOnly
										aria-label={a.toggleTool(label)}
										onClick={() => toggleHidden(id)}
									>
										<Icon icon={isHidden ? EyeOff : Eye} size="sm" />
									</Button>
								</div>
							);
						})}
					</div>
				</Card>

				<Card level={1}>
					<div className="flex flex-col gap-4 p-4">
						<div className="flex items-center justify-between gap-2 text-label text-type-caption">
							<span>{a.previewTitle}</span>
							<span>{isFormat ? a.previewFormatHint : a.previewSlashHint}</span>
						</div>

						{isFormat ? (
							<div className="flex flex-col items-start gap-3">
								<div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface-2 p-1 shadow-1">
									{(visible as FormatToolId[]).map((id) => {
										if (id === "block") {
											return (
												<span
													key={id}
													className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-ink text-type-label"
												>
													{formatLabels.block}
													<Icon icon={ChevronDown} size="sm" />
												</span>
											);
										}
										if (id === "ai") {
											return (
												<span
													key={id}
													className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-ink text-type-label"
												>
													<AiMark />
													{formatLabels.ai}
												</span>
											);
										}
										const Glyph = FORMAT_ICONS[id];
										return (
											<span key={id} className="inline-flex size-7 items-center justify-center rounded-sm text-ink">
												{Glyph ? <Icon icon={Glyph} size="sm" /> : null}
											</span>
										);
									})}
								</div>
								<p className="m-0 text-ink text-type-body">
									산책로는 <mark className="rounded-xs bg-selected px-1 text-ink">강을 따라 4km</mark> 이어집니다.
								</p>
							</div>
						) : (
							<div className="flex w-56 flex-col gap-0.5 rounded-lg border border-border bg-surface-2 p-1 shadow-1">
								{(visible as BlockToolId[]).slice(0, 6).map((id) => {
									const Glyph = BLOCK_ICONS[id];
									return (
										<div key={id} className="flex h-7 items-center gap-2 rounded-sm px-2 text-ink text-type-menu">
											<span className="text-label">
												<Icon icon={Glyph} size="sm" />
											</span>
											<span className="truncate">{m.editor.slash.items[id]}</span>
										</div>
									);
								})}
							</div>
						)}
					</div>
				</Card>
			</div>
		</div>
	);
}
