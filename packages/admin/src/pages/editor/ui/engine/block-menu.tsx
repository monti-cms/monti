import { Icon, MenuCheckboxItem, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, Submenu } from "@monti-cms/ui";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Copy, Heading, Repeat2, Trash2 } from "lucide-react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { TEXT_ALIGNS, type TextAlign, textAlignOf } from "../../model/text-align.ts";
import { TURN_KINDS } from "./block-kinds.ts";
import {
	canAlign,
	canMove,
	canTurn,
	deleteBlock,
	duplicateBlock,
	kindOf,
	moveBlock,
	type TurnKind,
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
					<MenuRadioGroup
						value={current}
						onValueChange={(kind: TurnKind) => editBody(editor, (tr) => turnInto(tr, pos, kind))}
					>
						{TURN_KINDS.map(({ kind, icon }) => (
							<MenuRadioItem key={kind} value={kind}>
								<Icon icon={icon} />
								{m.slash.items[kind]}
							</MenuRadioItem>
						))}
					</MenuRadioGroup>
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
					<MenuRadioGroup
						value={aligned}
						onValueChange={(align: TextAlign) =>
							editBody(editor, (tr) => closeHistory(tr).setNodeAttribute(pos, "align", align))
						}
					>
						{TEXT_ALIGNS.map((align) => (
							<MenuRadioItem key={align} value={align}>
								<Icon icon={ALIGN_ICONS[align]} />
								{m.handle.aligns[align]}
							</MenuRadioItem>
						))}
					</MenuRadioGroup>
				</Submenu>
			) : null}
			{node.type.name === "table" ? (
				<MenuCheckboxItem
					checked={header}
					onCheckedChange={(checked) =>
						editBody(editor, (tr) => closeHistory(tr).setNodeAttribute(pos, "header", checked ? true : null))
					}
				>
					<Icon icon={Heading} />
					{m.table.headerRow}
				</MenuCheckboxItem>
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
