import {
	Anchored,
	BlockBarPlace,
	FloatingBar,
	FloatingBarButton,
	FloatingBarSeparator,
	Icon,
	Popover,
} from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { CornerLeftUp, Settings, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { type CustomBlock, customNodeOf } from "../../model/block-registry.ts";
import { type AttrErrors, attrFields, changeAttrs } from "../../model/zod-attrs.ts";
import { AttrFields } from "../attr-fields.tsx";
import { removeBlock } from "./block-edits.ts";
import { blockBox } from "./block-spots.ts";
import { editBody, setBlockAttrs, typeBlockAttr, useBodyHost } from "./body-host.tsx";
import { activeCustom, customAround } from "./custom-edits.ts";
import { useBarPlace } from "./use-bar-place.ts";

type Attrs = Readonly<Record<string, unknown>>;

const NO_ATTRS: Attrs = {};

/**
 * 본문에 있는 맞춤 블록의 속성 칸들. 올바른 값은 바로 본문에 들어가고, 잘못된 값은 칸에만 남아 까닭을 보인다. 창을 닫으면 본문의 값으로
 * 돌아온다.
 */
function LiveAttrs({
	custom,
	attrs,
	onCommit,
}: {
	custom: CustomBlock;
	attrs: Attrs;
	onCommit: (name: string, attrs: Attrs) => void;
}) {
	const m = useMessages().editor.custom;
	const [held, setHeld] = useState<{ patch: Attrs; errors: AttrErrors | null }>({ patch: NO_ATTRS, errors: null });
	const change = (name: string, value: unknown) => {
		const { [name]: _was, ...others } = held.patch;
		const patch = { ...others, [name]: value };
		const all = changeAttrs(custom, attrs, patch, m);
		// 다른 칸이 잘못된 채여도 이 칸만으로 올바르면 이것은 넣는다.
		const own = all.errors ? changeAttrs(custom, attrs, { [name]: value }, m) : all;
		if (!own.errors) onCommit(name, own.attrs);
		setHeld({ patch: all.errors ? (own.errors ? patch : others) : NO_ATTRS, errors: all.errors });
	};
	return (
		<AttrFields
			fields={attrFields(custom)}
			attrs={{ ...attrs, ...held.patch }}
			errors={held.errors}
			onChange={change}
		/>
	);
}

/** 본문이 한 번이라도 초점을 받았는지. 처음 연 본문에서는 커서가 첫 블록에 있어도 막대를 띄우지 않는다. */
function useTouched(editor: Editor): boolean {
	const [touched, setTouched] = useState(editor.isFocused);
	useEffect(() => {
		const touch = () => setTouched(true);
		editor.on("focus", touch);
		return () => {
			editor.off("focus", touch);
		};
	}, [editor]);
	return touched;
}

/** 고르거나 커서가 있는 맞춤 블록의 막대: 바깥 블록 고르기 · 속성 편집 · 지우기. 겹쳐 있으면 가장 안쪽 블록의 것 하나만 선다. */
export function CustomTools({ editor }: { editor: Editor }) {
	const m = useMessages().editor.custom;
	const { registry } = useBodyHost();
	useEditorState({ editor, selector: ({ transactionNumber }) => transactionNumber });
	const active = activeCustom(editor.state);
	const custom = active && registry.get(customNodeOf(active.node.type.name)?.type ?? "");
	const [placement, barRef] = useBarPlace(editor, active?.pos ?? null);
	if (!useTouched(editor) || !active || !custom) return null;
	const { pos, node } = active;
	const outer = customAround(editor.state.doc.resolve(pos));
	const commit = (name: string, attrs: Attrs) => {
		const isTyped = attrFields(custom).some((each) => each.name === name && /string|number/.test(each.kind));
		if (isTyped) typeBlockAttr(editor, pos, "attrs", attrs, name);
		else setBlockAttrs(editor, pos, { attrs });
	};
	return (
		<Anchored anchor={{ spot: () => blockBox(editor.view, pos), context: editor.view.dom }} place="over-box">
			<div className="pointer-events-auto">
				<BlockBarPlace placement={placement}>
					<div ref={barRef}>
						<FloatingBar label={custom.type}>
							<span className="max-w-48 truncate ps-2 pe-1 text-ink-soft text-type-label">{custom.type}</span>
							{outer ? (
								<FloatingBarButton label={m.outer} onClick={() => editor.commands.setNodeSelection(outer.pos)}>
									<Icon icon={CornerLeftUp} />
								</FloatingBarButton>
							) : null}
							{attrFields(custom).length > 0 ? (
								<FloatingBarButton
									label={m.edit}
									trigger={(button) => (
										<Popover key={String(node.attrs.blockId)} trigger={button} title={custom.type} size="md">
											<LiveAttrs custom={custom} attrs={node.attrs.attrs ?? NO_ATTRS} onCommit={commit} />
										</Popover>
									)}
								>
									<Icon icon={Settings} />
								</FloatingBarButton>
							) : null}
							<FloatingBarSeparator />
							<FloatingBarButton
								label={m.remove}
								tone="danger"
								onClick={() => editBody(editor, (tr) => removeBlock(tr, pos), { scroll: false })}
							>
								<Icon icon={Trash2} />
							</FloatingBarButton>
						</FloatingBar>
					</div>
				</BlockBarPlace>
			</div>
		</Anchored>
	);
}
