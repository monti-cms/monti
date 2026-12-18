import { TextSelection, type Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { Asterisk, Image, type LucideIcon, Minus, Paperclip, Table } from "lucide-react";
import type { Messages } from "../../../../shared/i18n/ko.ts";
import { SLASH_GROUPS, type SlashEntry, type SlashGroup } from "../../model/slash-filter.ts";
import { insertBlock } from "./block-edits.ts";
import { TURN_KINDS } from "./block-kinds.ts";
import { type TurnKind, turnInto, turnTarget } from "./block-transforms.ts";
import type { BodyHost } from "./body-host.tsx";
import { insertFootnote } from "./footnote-tree.ts";
import { insertMedia } from "./media-nodes.ts";
import { insertTable } from "./table-commands.ts";

export interface SlashItem extends SlashEntry {
	id: keyof Messages["editor"]["slash"]["items"];
	icon: LucideIcon;
	/** 본문을 고친다. 친 글(`/…`)을 지운 것과 같은 트랜잭션이라 되돌리기 한 번에 함께 되돌아온다. */
	edit?: (tr: Transaction) => void;
	/** 본문을 고친 뒤 이어서 할 일(미디어 고르기). */
	after?: (editor: Editor, host: BodyHost) => void;
}

/** 커서가 있는 빈 줄을 그 종류로 바꾼다. 글이 있는 줄이면 그대로 두고 아래에 새로 만든다. */
function startBlock(tr: Transaction, kind: TurnKind): void {
	const { paragraph } = tr.doc.type.schema.nodes;
	if (tr.selection.$from.parent.content.size > 0 && paragraph) {
		const below = tr.selection.$from.after();
		tr.insert(below, paragraph.create()).setSelection(TextSelection.create(tr.doc, below + 1));
	}
	turnInto(tr, turnTarget(tr.selection.$from), kind);
}

/** 구분선을 넣는다. */
function insertDivider(tr: Transaction): void {
	const { horizontalRule } = tr.doc.type.schema.nodes;
	if (horizontalRule) insertBlock(tr, horizontalRule.create());
}

/** 미디어 피커를 열고, 고른 파일들을 커서 자리에 넣는다. */
const pickInto =
	(kind: "image" | "file"): SlashItem["after"] =>
	(editor, host) =>
		host.pickMedia({ kind, many: true, onPick: (items) => insertMedia(editor, kind, items) });

const KEYWORDS: Record<TurnKind, string> = {
	paragraph: "p paragraph text 본문",
	h1: "h1 heading",
	h2: "h2 heading",
	h3: "h3 heading",
	bulletList: "ul bullet list 글머리",
	orderedList: "ol ordered numbered list",
	checklist: "todo task checklist 체크리스트",
	quote: "quote blockquote",
	codeBlock: "code codeblock",
};

/** `/` 메뉴의 항목. 묶음 순서대로다. */
export function buildSlashItems(labels: Messages["editor"]["slash"]["items"]): SlashItem[] {
	const turns = TURN_KINDS.map(({ kind, icon, hint }): SlashItem => {
		const group: SlashGroup = kind === "codeBlock" ? "advanced" : "basic";
		const edit = (tr: Transaction) => startBlock(tr, kind);
		return { id: kind, group, label: labels[kind], keywords: KEYWORDS[kind], icon, hint, edit };
	});
	const inserts: Omit<SlashItem, "label">[] = [
		{ id: "divider", group: "basic", keywords: "hr divider", hint: "---", icon: Minus, edit: insertDivider },
		{ id: "image", group: "media", keywords: "image picture photo 사진 그림", icon: Image, after: pickInto("image") },
		{ id: "file", group: "media", keywords: "file attachment 첨부", icon: Paperclip, after: pickInto("file") },
		{ id: "table", group: "advanced", keywords: "table grid", icon: Table, edit: insertTable },
		{ id: "footnote", group: "advanced", keywords: "footnote note", icon: Asterisk, edit: insertFootnote },
	];
	const all = [...turns, ...inserts.map((item) => ({ ...item, label: labels[item.id] }))];
	return SLASH_GROUPS.flatMap((group) => all.filter((item) => item.group === group));
}
