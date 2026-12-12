import { Icon } from "@monti-cms/ui";
import { Code2, Heading1, Heading2, Heading3, Image, List, ListOrdered, Minus, Pilcrow, Quote } from "lucide-react";
import { useEffect, useState } from "react";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import { BLOCK_TOOL_IDS, type BlockToolId, resolveTools } from "./editor-tools.ts";

// `/` 슬래시 블록 메뉴: 빈 문단이나 문단 맨 앞에서 `/`를 치면 커서 아래에 떠서 블록을 바로 바꾼다.
// `설정 → 관리자`의 `/ 블록 메뉴` 순서 · 숨김 설정(`editorTools.blockMenu`)을 그대로 따른다.

export interface SlashState {
	blockId: string;
	query: string;
	x: number;
	y: number;
}

const ICONS: Record<BlockToolId, typeof Pilcrow> = {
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

const KEYWORDS: Record<BlockToolId, string> = {
	paragraph: "p text paragraph 본문 문단",
	h1: "h1 heading1 title 제목 1 큰제목",
	h2: "h2 heading2 subtitle 제목 2 소제목",
	h3: "h3 heading3 제목 3 작은제목",
	bulletList: "ul bullet list 글머리 목록",
	orderedList: "ol ordered number list 번호 목록",
	quote: "blockquote quote 인용",
	codeBlock: "code pre 코드 블록",
	divider: "hr line divider 구분선",
	image: "img photo image 그림 이미지 사진",
};

export function SlashBlockMenu({
	state,
	onPick,
	onClose,
}: {
	state: SlashState | null;
	onPick: (kind: BlockToolId) => void;
	onClose: () => void;
}) {
	const m = useMessages();
	const [editorTools] = usePref("editorTools");
	const [active, setActive] = useState(0);

	const { visible } = resolveTools(BLOCK_TOOL_IDS, editorTools.blockMenu);
	const needle = (state?.query ?? "").trim().toLowerCase();
	const items = visible.filter((id) => {
		if (needle === "") return true;
		const label = m.editor.slash.items[id].toLowerCase();
		return label.includes(needle) || KEYWORDS[id].includes(needle);
	});

	const safeActive = items.length === 0 ? 0 : Math.min(active, items.length - 1);

	useEffect(() => {
		if (state) setActive(0);
	}, [state?.blockId, state?.query, state]);

	useEffect(() => {
		if (!state) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.isComposing || event.keyCode === 229) return;
			const activeEl = document.activeElement as HTMLElement | null;
			if (!activeEl?.closest(`[data-block-id="${CSS.escape(state.blockId)}"]`)) {
				onClose();
				return;
			}
			if (event.key === "ArrowDown") {
				event.preventDefault();
				setActive((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length));
			} else if (event.key === "ArrowUp") {
				event.preventDefault();
				setActive((prev) => (items.length === 0 ? 0 : (prev - 1 + items.length) % items.length));
			} else if (event.key === "Enter") {
				const picked = items[safeActive];
				if (picked) {
					event.preventDefault();
					onPick(picked);
				}
			} else if (event.key === "Escape") {
				event.preventDefault();
				onClose();
			}
		};
		const onFocusIn = (event: FocusEvent) => {
			const target = event.target as HTMLElement | null;
			if (
				!target?.closest(`[data-block-id="${CSS.escape(state.blockId)}"]`) &&
				!target?.closest('[data-slot="editor-slash-menu"]')
			) {
				onClose();
			}
		};
		window.addEventListener("keydown", onKeyDown, true);
		document.addEventListener("focusin", onFocusIn);
		return () => {
			window.removeEventListener("keydown", onKeyDown, true);
			document.removeEventListener("focusin", onFocusIn);
		};
	}, [state, items, safeActive, onPick, onClose]);

	if (!state) return null;

	const left = Math.max(12, Math.min(window.innerWidth - 252, state.x));
	const top = Math.min(window.innerHeight - 280, state.y + 6);

	return (
		<div
			role="listbox"
			aria-label={m.editor.slash.label}
			data-slot="editor-slash-menu"
			data-monti-level="2"
			onMouseDown={(event) => event.preventDefault()}
			style={{ left: `${left}px`, top: `${top}px` }}
			className="fixed z-40 flex max-h-68 w-60 flex-col gap-0.5 overflow-y-auto rounded-lg border border-border bg-surface-2 p-1 shadow-2"
		>
			<div className="px-2 py-1 text-muted text-type-caption">{m.editor.slash.label}</div>
			{items.length === 0 ? (
				<div className="px-2 py-2 text-muted text-type-label">{m.editor.slash.empty}</div>
			) : (
				items.map((id, index) => (
					<button
						key={id}
						type="button"
						role="option"
						aria-selected={index === safeActive}
						data-active={index === safeActive || undefined}
						onMouseEnter={() => setActive(index)}
						onClick={() => onPick(id)}
						className="flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-sm border-0 bg-transparent px-2 text-start font-sans text-ink text-type-menu outline-none hover:bg-hover focus-visible:bg-selected data-active:bg-selected"
					>
						<span className="text-label">
							<Icon icon={ICONS[id]} size="sm" />
						</span>
						<span className="flex-1 truncate">{m.editor.slash.items[id]}</span>
					</button>
				))
			)}
		</div>
	);
}
