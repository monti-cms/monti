import { Anchored, CommandList, CommandListEmpty, CommandListGroup, CommandListItem, Icon } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useEffect, useId } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { SLASH_GROUPS } from "../model/slash-filter.ts";
import { type SlashCommand, textAnchor } from "./engine/floating-position.ts";
import type { SlashItem } from "./engine/slash-items.ts";

export interface SlashMenuProps {
	editor: Editor;
	command: SlashCommand;
	items: readonly SlashItem[];
	selectedIndex: number;
	onHover: (index: number) => void;
	onSelect: (item: SlashItem) => void;
}

/** `/`를 치거나 손잡이의 `+`를 눌렀을 때 뜨는 블록 목록. 초점은 본문에 남고, 고른 줄은 본문 칸의 속성으로 알린다. */
export function SlashMenu({ editor, command, items, selectedIndex, onHover, onSelect }: SlashMenuProps) {
	const m = useMessages().editor.slash;
	const id = useId();
	const itemId = (item: SlashItem | undefined) => (item ? `${id}-${item.id}` : "");
	const active = itemId(items[selectedIndex]);
	const { dom } = editor.view;
	useEffect(() => {
		dom.setAttribute("aria-controls", id);
		dom.setAttribute("aria-activedescendant", active);
		return () => {
			dom.removeAttribute("aria-controls");
			dom.removeAttribute("aria-activedescendant");
		};
	}, [dom, id, active]);
	return (
		<Anchored anchor={textAnchor(editor.view, command.from)} place="below-start" overPanels>
			<CommandList label={m.label} id={id}>
				{items.length === 0 ? <CommandListEmpty>{m.empty}</CommandListEmpty> : null}
				{SLASH_GROUPS.map((group) => {
					const rows = items.filter((item) => item.group === group);
					if (rows.length === 0) return null;
					return (
						<CommandListGroup key={group} heading={m.groups[group]}>
							{rows.map((item) => (
								<CommandListItem
									key={item.id}
									id={itemId(item)}
									icon={<Icon icon={item.icon} />}
									label={item.label}
									hint={item.hint}
									active={items[selectedIndex] === item}
									onSelect={() => onSelect(item)}
									onHover={() => onHover(items.indexOf(item))}
								/>
							))}
						</CommandListGroup>
					);
				})}
			</CommandList>
		</Anchored>
	);
}
