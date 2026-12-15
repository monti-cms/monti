import { Button, Icon } from "@monti-cms/ui";
import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import {
	Asterisk,
	Code2,
	Heading1,
	Heading2,
	Heading3,
	Image,
	List,
	ListOrdered,
	ListTodo,
	type LucideIcon,
	Minus,
	Paperclip,
	Pilcrow,
	Quote,
	Table,
} from "lucide-react";
import type { RefObject } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import type { BodyHost } from "./engine/body-host.tsx";
import { insertFootnote } from "./engine/footnote-tree.ts";
import { insertMedia } from "./engine/media-nodes.ts";
import { insertTable } from "./engine/table-commands.ts";

export interface SlashItem {
	id: string;
	label: string;
	keywords: string;
	icon: LucideIcon;
	/** 문단 안에 넣는 항목. 글자에 바로 붙여 `/`를 쳐도 고를 수 있다. */
	inline?: boolean;
	run: (editor: Editor, range: { from: number; to: number }, host: BodyHost) => void;
}

/** 트랜잭션을 고치는 함수를 TipTap 명령으로 쓴다. */
const applyTo =
	(edit: (tr: Transaction) => void) =>
	({ tr }: { tr: Transaction }) => {
		edit(tr);
		return true;
	};

/** `/` 슬래시 메뉴 항목 목록. */
export function buildSlashItems(labels: Messages["editor"]["slash"]["items"]): SlashItem[] {
	return [
		{
			id: "paragraph",
			label: labels.paragraph,
			keywords: "p paragraph text 본문 문단",
			icon: Pilcrow,
			run: (editor, range) => editor.chain().focus().deleteRange(range).setParagraph().run(),
		},
		{
			id: "h1",
			label: labels.h1,
			keywords: "h1 heading 제목 1",
			icon: Heading1,
			run: (editor, range) => editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run(),
		},
		{
			id: "h2",
			label: labels.h2,
			keywords: "h2 heading 제목 2",
			icon: Heading2,
			run: (editor, range) => editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run(),
		},
		{
			id: "h3",
			label: labels.h3,
			keywords: "h3 heading 제목 3",
			icon: Heading3,
			run: (editor, range) => editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run(),
		},
		{
			id: "bulletList",
			label: labels.bulletList,
			keywords: "ul bullet list 글머리 목록",
			icon: List,
			run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBulletList().run(),
		},
		{
			id: "orderedList",
			label: labels.orderedList,
			keywords: "ol ordered number 번호 목록",
			icon: ListOrdered,
			run: (editor, range) => editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
		},
		{
			id: "quote",
			label: labels.quote,
			keywords: "quote blockquote 인용",
			icon: Quote,
			run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
		},
		{
			id: "codeBlock",
			label: labels.codeBlock,
			keywords: "code codeblock 코드 블록",
			icon: Code2,
			run: (editor, range) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
		},
		{
			id: "divider",
			label: labels.divider,
			keywords: "hr divider 구분선",
			icon: Minus,
			run: (editor, range) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
		},
		{
			id: "image",
			label: labels.image,
			keywords: "image picture photo 이미지 사진 그림",
			icon: Image,
			run: (editor, range, host) => {
				editor.chain().focus().deleteRange(range).run();
				host.pickMedia("image", (item) => insertMedia(editor, "image", item));
			},
		},
		{
			id: "file",
			label: labels.file,
			keywords: "file attachment 파일 첨부",
			icon: Paperclip,
			run: (editor, range, host) => {
				editor.chain().focus().deleteRange(range).run();
				host.pickMedia("file", (item) => insertMedia(editor, "file", item));
			},
		},
		{
			id: "checklist",
			label: labels.checklist,
			keywords: "todo task checklist 할 일 목록 체크리스트",
			icon: ListTodo,
			run: (editor, range) => editor.chain().focus().deleteRange(range).toggleList("taskList", "taskItem").run(),
		},
		{
			id: "table",
			label: labels.table,
			keywords: "table grid 표",
			icon: Table,
			run: (editor, range) => editor.chain().focus().deleteRange(range).command(applyTo(insertTable)).run(),
		},
		{
			id: "footnote",
			label: labels.footnote,
			keywords: "footnote note 각주",
			icon: Asterisk,
			inline: true,
			run: (editor, range) => editor.chain().focus().deleteRange(range).command(applyTo(insertFootnote)).run(),
		},
	];
}

export interface SlashMenuProps {
	items: readonly SlashItem[];
	selectedIndex: number;
	top: number;
	left: number;
	menuRef: RefObject<HTMLDivElement | null>;
	onSelect: (item: SlashItem) => void;
}

/** 빈 문단에 `/`를 입력했을 때 뜨는 블록 선택 메뉴. */
export function SlashMenu({ items, selectedIndex, top, left, menuRef, onSelect }: SlashMenuProps) {
	const m = useMessages();
	return (
		<div
			ref={menuRef}
			role="menu"
			aria-label={m.editor.slash.label}
			data-monti-surface="popover"
			style={{ top, left }}
			className="absolute z-30 flex max-h-80 w-52 flex-col gap-0.5 overflow-y-auto rounded-around-1.5 bg-popover p-1.5 shadow-float"
			onMouseDown={(event) => event.preventDefault()}
		>
			{items.length === 0 ? (
				<div className="px-2.5 py-2 text-ink-soft text-type-label">{m.editor.slash.empty}</div>
			) : (
				items.map((item, index) => (
					<div key={item.id} className={index === selectedIndex ? "rounded-control bg-fill" : "rounded-control"}>
						<Button role="menuitem" variant="quiet" size="sm" onClick={() => onSelect(item)}>
							<Icon icon={item.icon} size="sm" />
							<span className="flex-1 text-left">{item.label}</span>
						</Button>
					</div>
				))
			)}
		</div>
	);
}
