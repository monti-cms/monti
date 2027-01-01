import { TextSelection, type Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { Asterisk, Blocks, Image, type LucideIcon, Minus, Paperclip, Plug, Table } from "lucide-react";
import type { ResolvedEditorSlashItem } from "../../../../entities/plugin/model/status-bar.ts";
import type { AdminEditorSlashItem } from "../../../../entities/plugin/plugin.ts";
import type { Messages } from "../../../../shared/i18n/ko.ts";
import { type BlockRegistry, NO_CUSTOM_BLOCKS } from "../../model/block-registry.ts";
import { SLASH_GROUPS, type SlashEntry, type SlashGroup } from "../../model/slash-filter.ts";
import { initialAttrs } from "../../model/zod-attrs.ts";
import { insertBlock } from "./block-edits.ts";
import { TURN_KINDS } from "./block-kinds.ts";
import { type TurnKind, turnInto, turnTarget } from "./block-transforms.ts";
import { type BodyHost, editBody } from "./body-host.tsx";
import { insertCustom, newCustomNode } from "./custom-edits.ts";
import { textAnchor } from "./floating-position.ts";
import { insertFootnote } from "./footnote-tree.ts";
import { insertMedia } from "./media-nodes.ts";
import { insertTable } from "./table-commands.ts";

export interface SlashItem extends SlashEntry {
	id: string;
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

/** 맞춤 블록의 항목. 자식으로만 쓰는 블록과, 필수 속성을 자동으로 채우거나 받을 수 없는 블록은 뺀다. */
function customItems(registry: BlockRegistry): SlashItem[] {
	return [...registry.values()].flatMap((custom): SlashItem[] => {
		const { status } = initialAttrs(custom);
		if (custom.childOnly || status === "unsupported") return [];
		const insert = (tr: Transaction, attrs?: Record<string, unknown>) => {
			const node = newCustomNode(tr.doc.type.schema, registry, custom, attrs);
			if (node) insertCustom(tr, node);
		};
		const ask: SlashItem["after"] = (editor, host) =>
			host.askAttrs({
				custom,
				anchor: textAnchor(editor.view, editor.state.selection.from),
				onSubmit: (attrs) => editBody(editor, (tr) => insert(tr, attrs)),
			});
		const { type } = custom;
		const work = status === "ready" ? { edit: (tr: Transaction) => insert(tr) } : { after: ask };
		return [{ id: `custom-${type}`, group: "custom", label: type, keywords: type, icon: Blocks, ...work }];
	});
}

/** 플러그인이 등록한 `/` 슬래시 항목. 고르면 커서 아래에 플러그인 선택 창을 연다. */
function pluginSlashItems(items: readonly ResolvedEditorSlashItem<AdminEditorSlashItem>[]): SlashItem[] {
	return items.map(({ key, item, label, keywords }) => ({
		id: `plugin-${key}`,
		group: "plugin",
		label,
		keywords,
		icon: item.icon ?? Plug,
		after: (editor, host) =>
			host.openPluginSlash({
				key,
				item,
				anchor: textAnchor(editor.view, editor.state.selection.from),
			}),
	}));
}

/** `/` 메뉴의 항목. 묶음 순서대로다. */
export function buildSlashItems(
	labels: Messages["editor"]["slash"]["items"],
	registry: BlockRegistry = NO_CUSTOM_BLOCKS,
	plugins: readonly ResolvedEditorSlashItem<AdminEditorSlashItem>[] = [],
): SlashItem[] {
	const turns = TURN_KINDS.map(({ kind, icon, hint }): SlashItem => {
		const group: SlashGroup = kind === "codeBlock" ? "advanced" : "basic";
		const edit = (tr: Transaction) => startBlock(tr, kind);
		return { id: kind, group, label: labels[kind], keywords: KEYWORDS[kind], icon, hint, edit };
	});
	const inserts: (Omit<SlashItem, "label"> & { id: keyof typeof labels })[] = [
		{ id: "divider", group: "basic", keywords: "hr divider", hint: "---", icon: Minus, edit: insertDivider },
		{ id: "image", group: "media", keywords: "image picture photo 사진 그림", icon: Image, after: pickInto("image") },
		{ id: "file", group: "media", keywords: "file attachment 첨부", icon: Paperclip, after: pickInto("file") },
		{ id: "table", group: "advanced", keywords: "table grid", icon: Table, edit: insertTable },
		{ id: "footnote", group: "advanced", keywords: "footnote note", icon: Asterisk, edit: insertFootnote },
	];
	const all = [
		...turns,
		...inserts.map((item) => ({ ...item, label: labels[item.id] })),
		...customItems(registry),
		...pluginSlashItems(plugins),
	];
	return SLASH_GROUPS.flatMap((group) => all.filter((item) => item.group === group));
}
