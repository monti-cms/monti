import { Button, Icon, Menu, MenuItem } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { Plus } from "lucide-react";
import { useRef } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { CustomBlock } from "../../model/block-registry.ts";
import { useAddChild } from "./block-handle.ts";

/** 자식을 정한 컨테이너의 끝에 서는 더하기. 더할 수 있는 종류가 여럿이면 고르게 한다. */
export function AddChild({
	editor,
	getPos,
	custom,
}: {
	editor: Editor;
	getPos: () => number | undefined;
	custom: CustomBlock;
}) {
	const m = useMessages().editor.custom;
	const place = useRef<HTMLDivElement>(null);
	const { choices, add: addTo } = useAddChild(editor, getPos, custom);
	const add = (type: string) => addTo(type, { anchor: place.current });
	const [only] = choices;
	if (only === undefined) return null;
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
