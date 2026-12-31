"use client";

import type { EditorBlockViewProps } from "@monti-cms/admin";
import { Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { defaultTab, TabList, tabItems, useTabIds } from "../../react/ui/tab-list";
import type { TabsAttrs } from "../../react/ui/tabs";
import { InlineText } from "./inline-text";
import { ToolButton } from "./tool-button";
import { useShownChild } from "./use-shown-child";

/** 본문에서 고치는 탭들. 보이는 탭의 이름은 탭 막대에서 바로 고친다. */
export function TabsEditor(props: EditorBlockViewProps<TabsAttrs>) {
	const { attrs, block, children, readOnly, selected, childAt = null } = props;
	const { setAttrs, addChild, setChildAttrs, removeChild, focusChild } = props;
	const items = tabItems(block);
	const first = defaultTab(items, attrs.defaultValue);
	const [picked, setPicked] = useState(childAt ?? first);
	const [before, setBefore] = useState(childAt);
	if (before !== childAt) {
		setBefore(childAt);
		if (childAt !== null) setPicked(childAt);
	}
	const shown = Math.min(picked, Math.max(0, items.length - 1));
	const idOf = useTabIds();
	const { ref, show } = useShownChild<HTMLDivElement>(shown, { idOf, onReveal: setPicked });
	/** `index`번째 탭을 보이고 커서도 옮긴다. 숨은 탭에는 커서가 서지 못해 먼저 보인다. */
	const open = (index: number) => {
		show(index);
		setPicked(index);
		focusChild?.(index);
	};
	/** 처음 보일 탭으로 정해 둔 탭을 보고 있는지. */
	const isDefault = shown === first && items[shown]?.label === attrs.defaultValue;

	const rename = (label: string) =>
		label !== "" && setChildAttrs?.(shown, { label }, isDefault ? { defaultValue: label } : undefined) === true;
	const add = () => {
		if (addChild?.("tab", { label: `새 탭 ${items.length + 1}` })) open(items.length);
	};
	const remove = () => {
		if (removeChild?.(shown, isDefault ? { defaultValue: undefined } : undefined)) open(Math.max(0, shown - 1));
	};
	return (
		<div className="monti-block monti-block-tabs">
			{readOnly ? (
				<TabList items={items} shown={shown} onShow={open} idOf={idOf} />
			) : (
				<div className="monti-block-tabs-bar">
					{items.map(({ key, label }, index) =>
						index === shown ? (
							<div key={key} id={idOf("tab", index)} className="monti-block-tabs-tab" data-shown="">
								<InlineText value={label} label="탭 이름" controls={idOf("panel", index)} onCommit={rename} />
							</div>
						) : (
							<button
								key={key}
								type="button"
								id={idOf("tab", index)}
								aria-controls={idOf("panel", index)}
								className="monti-block-tabs-tab"
								onClick={() => open(index)}
							>
								{label}
							</button>
						),
					)}
					<ToolButton icon={Plus} label="탭 추가" onClick={add} />
					<div className="monti-block-tools" data-active={selected || childAt !== null || undefined}>
						<ToolButton
							icon={Star}
							label="처음 보일 탭"
							pressed={shown === first}
							onClick={() => setAttrs({ defaultValue: items[shown]?.label })}
						/>
						{items.length > 1 ? <ToolButton icon={Trash2} label="탭 삭제" onClick={remove} /> : null}
					</div>
				</div>
			)}
			<div ref={ref} className="monti-block-tabs-body">
				{children}
			</div>
		</div>
	);
}
