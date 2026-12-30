import { Button, Icon, Menu, MenuItem } from "@monti-cms/ui";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import { Plus } from "lucide-react";
import { useRef } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { editBody, useBodyHost } from "./body-host.tsx";
import { appendChildren, childStart, newChildNode, newCustomNode } from "./custom-edits.ts";

/** 자식을 정한 컨테이너의 끝에 서는 더하기. 더할 수 있는 종류가 여럿이면 고르게 한다. */
export function AddChild({
	editor,
	getPos,
	childTypes,
}: {
	editor: Editor;
	getPos: () => number | undefined;
	childTypes: readonly string[];
}) {
	const m = useMessages().editor.custom;
	const host = useBodyHost();
	const { registry } = host;
	const { schema } = editor;
	const place = useRef<HTMLDivElement>(null);
	const choices = childTypes.filter((type) => childStart(registry, type) !== null);
	const [only] = choices;
	if (only === undefined) return null;

	const append = (nodes: readonly (ProseMirrorNode | null | undefined)[]) => {
		const pos = getPos();
		const made = nodes.filter((node): node is ProseMirrorNode => Boolean(node));
		if (pos !== undefined) editBody(editor, (tr) => appendChildren(tr, pos, made));
	};
	const add = (type: string) => {
		const custom = registry.get(type);
		const start = childStart(registry, type);
		if (start === "ready") append([newChildNode(schema, registry, type)]);
		else if (start === "pick-media") {
			host.pickMedia({
				kind: type === "image" ? "image" : "file",
				many: true,
				onPick: (items) => append(items.map(({ id }) => schema.nodes[type]?.create({ mediaId: id }))),
			});
		} else if (custom && place.current) {
			const onSubmit = (attrs: Record<string, unknown>) => append([newCustomNode(schema, registry, custom, attrs)]);
			host.askAttrs({ custom, anchor: place.current, onSubmit });
		}
	};
	const icon = <Icon icon={Plus} size="sm" />;
	return (
		<div ref={place} contentEditable={false} className="flex w-fit select-none pt-1">
			{choices.length === 1 ? (
				<Button variant="quiet" size="sm" aria-label={m.addChild(only)} onClick={() => add(only)}>
					{icon}
					{m.add}
				</Button>
			) : (
				<Menu
					trigger={
						<Button variant="quiet" size="sm">
							{icon}
							{m.add}
						</Button>
					}
				>
					{choices.map((type) => (
						<MenuItem key={type} onClick={() => add(type)}>
							{type}
						</MenuItem>
					))}
				</Menu>
			)}
		</div>
	);
}
