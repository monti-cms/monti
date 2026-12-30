import { Anchored, BlockHandle, DropLine, HeldBlock, Menu } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../../shared/i18n/ko.ts";
import { customNodeOf } from "../../model/block-registry.ts";
import { BlockMenuItems } from "./block-menu.tsx";
import { blockBox, handleSpot } from "./block-spots.ts";
import { addBelow, type BlockPlace, kindOf } from "./block-transforms.ts";
import { editBody } from "./body-host.tsx";
import { type BlockDrag, useBlockDrag } from "./use-block-drag.ts";
import { useBlockTarget } from "./use-block-target.ts";

/** 블록 종류의 이름. 본문에 넣는 이름과 같고, 이름이 없는 종류면 빈 글이다. */
function nameOf({ slash, toolbar }: Messages["editor"], { state }: Editor, pos: number): string {
	const node = state.doc.nodeAt(pos);
	if (!node) return "";
	const kind = kindOf(node, state.doc.resolve(pos).parent);
	if (kind) return slash.items[kind];
	const { name } = node.type;
	if (name === "heading") return toolbar.heading(node.attrs.level);
	if (name === "horizontalRule") return slash.items.divider;
	return name === "image" || name === "file" || name === "table" ? slash.items[name] : (customNodeOf(name)?.type ?? "");
}

/** 끄는 블록 조각과 놓일 자리의 선. */
function DragMarks({ editor, drag: { pos, x, y, drop } }: { editor: Editor; drag: BlockDrag }) {
	const m = useMessages().editor;
	const { view, state } = editor;
	const context = view.dom;
	const line = (place: BlockPlace) => () => {
		const { left, top, width, height } = blockBox(view, place.pos);
		return { left, top: place.place === "before" ? top - 3 : top + height + 1, width, height: 2 };
	};
	return (
		<>
			{drop ? (
				<Anchored anchor={{ spot: line(drop), context }} place="over-box">
					<DropLine />
				</Anchored>
			) : null}
			{/* 포인터를 따라가므로 본문과 이어 두지 않는다. 이어 두면 포인터가 본문 칸을 벗어날 때 숨는다. */}
			<Anchored anchor={{ spot: () => ({ left: x + 12, top: y }) }} place="below-start">
				<HeldBlock kind={nameOf(m, editor, pos)} text={state.doc.nodeAt(pos)?.textContent} />
			</Anchored>
		</>
	);
}

export interface BlockToolsProps {
	editor: Editor;
	/** `+`로 커서를 빈 줄에 둔 뒤. 여기서 슬래시 메뉴를 연다. */
	onAdded: () => void;
}

/** 본문 블록 왼쪽의 손잡이: `+`로 더하고, 손잡이를 누르면 메뉴를, 끌면 블록을 옮긴다. 읽기 전용에서는 두지 않는다. */
export function BlockTools({ editor, onAdded }: BlockToolsProps) {
	const m = useMessages().editor;
	const { pos, hold } = useBlockTarget(editor);
	const { drag, start } = useBlockDrag(editor);
	const at = drag?.pos ?? pos;
	if (at === null) return null;
	const isTable = editor.state.doc.nodeAt(at)?.type.name === "table";
	return (
		<>
			<Anchored anchor={{ spot: () => handleSpot(editor.view, at), context: editor.view.dom }} place="block-left">
				<BlockHandle
					addLabel={m.handle.add}
					gripLabel={isTable ? m.table.blockMenu : m.handle.grip}
					active={drag !== null}
					onAdd={() => {
						editBody(editor, (tr) => addBelow(tr, at));
						onAdded();
					}}
					onGripPointerDown={(event) => start(event, at)}
					gripTrigger={(grip) => (
						<Menu trigger={grip} onOpenChange={hold}>
							<BlockMenuItems editor={editor} pos={at} />
						</Menu>
					)}
				/>
			</Anchored>
			{drag ? <DragMarks editor={editor} drag={drag} /> : null}
		</>
	);
}
