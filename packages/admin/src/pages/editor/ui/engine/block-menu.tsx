import { Icon, MenuItem, MenuSeparator, Submenu } from "@monti-cms/ui";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	ArrowDown,
	ArrowUp,
	Check,
	Copy,
	Heading,
	Repeat2,
	Trash2,
} from "lucide-react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { TEXT_ALIGNS, textAlignOf } from "../../model/text-align.ts";
import { TURN_KINDS } from "./block-kinds.ts";
import {
	canAlign,
	canMove,
	canTurn,
	deleteBlock,
	duplicateBlock,
	kindOf,
	moveBlock,
	turnInto,
} from "./block-transforms.ts";
import { editBody } from "./body-host.tsx";

const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight };

/** 손잡이 메뉴의 항목. 그 블록에 할 수 없는 일은 두지 않는다. */
export function BlockMenuItems({ editor, pos }: { editor: Editor; pos: number }) {
	const m = useMessages().editor;
	const { doc } = editor.state;
	const node = doc.nodeAt(pos);
	if (!node) return null;
	const current = kindOf(node, doc.resolve(pos).parent);
	const header = node.attrs.header === true;
	// 정렬을 정하지 않은 글은 왼쪽에 붙어 보인다.
	const aligned = textAlignOf(node.attrs.align) ?? "left";
	const edit = (change: (tr: Transaction) => void) => () => editBody(editor, change);
	const checked = <Icon icon={Check} />;
	return (
		<>
			{canTurn(node) ? (
				<Submenu
					label={
						<>
							<Icon icon={Repeat2} />
							{m.handle.turnInto}
						</>
					}
				>
					{TURN_KINDS.map(({ kind, icon }) => (
						<MenuItem
							key={kind}
							role="menuitemradio"
							aria-checked={kind === current}
							trail={kind === current ? checked : undefined}
							onClick={edit((tr) => turnInto(tr, pos, kind))}
						>
							<Icon icon={icon} />
							{m.slash.items[kind]}
						</MenuItem>
					))}
				</Submenu>
			) : null}
			{canAlign(node) ? (
				<Submenu
					label={
						<>
							<Icon icon={ALIGN_ICONS[aligned]} />
							{m.handle.align}
						</>
					}
				>
					{TEXT_ALIGNS.map((align) => (
						<MenuItem
							key={align}
							aria-current={align === aligned ? "true" : undefined}
							trail={align === aligned ? checked : undefined}
							onClick={edit((tr) => closeHistory(tr).setNodeAttribute(pos, "align", align))}
						>
							<Icon icon={ALIGN_ICONS[align]} />
							{m.handle.aligns[align]}
						</MenuItem>
					))}
				</Submenu>
			) : null}
			{node.type.name === "table" ? (
				<MenuItem
					role="menuitemcheckbox"
					aria-checked={header}
					trail={header ? checked : undefined}
					onClick={edit((tr) => closeHistory(tr).setNodeAttribute(pos, "header", header ? null : true))}
				>
					<Icon icon={Heading} />
					{m.table.headerRow}
				</MenuItem>
			) : null}
			{canMove(doc, pos, -1) ? (
				<MenuItem onClick={edit((tr) => moveBlock(tr, pos, -1))}>
					<Icon icon={ArrowUp} />
					{m.handle.up}
				</MenuItem>
			) : null}
			{canMove(doc, pos, 1) ? (
				<MenuItem onClick={edit((tr) => moveBlock(tr, pos, 1))}>
					<Icon icon={ArrowDown} />
					{m.handle.down}
				</MenuItem>
			) : null}
			<MenuItem onClick={edit((tr) => duplicateBlock(tr, pos))}>
				<Icon icon={Copy} />
				{m.handle.duplicate}
			</MenuItem>
			<MenuSeparator />
			<MenuItem danger onClick={edit((tr) => deleteBlock(tr, pos))}>
				<Icon icon={Trash2} />
				{m.handle.remove}
			</MenuItem>
		</>
	);
}
