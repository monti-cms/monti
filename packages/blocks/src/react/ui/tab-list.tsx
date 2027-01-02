"use client";

import type { Block } from "@monti-cms/core";
import { type KeyboardEvent, useId, useRef } from "react";
import { type BlockLabels, formatLabel, labelOf } from "../labels";

export interface TabItem {
	key: string;
	label: string;
	value: string;
}

/** `tabs` 블록의 탭들. 이름이 비면 차례로 부른다. */
export const tabItems = (block: Block, labels?: BlockLabels): TabItem[] =>
	(block.children ?? []).map(({ id, attrs }, index) => ({
		key: id || String(index),
		label: String(attrs?.label || formatLabel(labelOf(labels, "tab"), { number: index + 1 })),
		value: String(attrs?.label || formatLabel(labelOf(undefined, "tab"), { number: index + 1 })),
	}));

/** 탭 막대 하나에서 탭과 패널에 붙일 `id`를 만드는 함수. */
export function useTabIds(): TabListProps["idOf"] {
	const id = useId();
	return (part, index) => `${id}${part}-${index}`;
}

/** 처음 보일 탭의 차례. `defaultValue`와 이름이 같은 탭이 없으면 첫 탭이다. */
export const defaultTab = (items: readonly TabItem[], defaultValue: string | undefined) =>
	Math.max(
		0,
		items.findIndex(({ value }) => value === defaultValue),
	);

/** 키를 눌러 옮겨 갈 탭의 차례. 탭을 옮기는 키가 아니면 `undefined`다. */
function targetOf(key: string, index: number, count: number): number | undefined {
	if (key === "Home") return 0;
	if (key === "End") return count - 1;
	if (key === "ArrowRight" || key === "ArrowDown") return (index + 1) % count;
	if (key === "ArrowLeft" || key === "ArrowUp") return (index - 1 + count) % count;
}

export interface TabListProps {
	items: readonly TabItem[];
	/** 보이는 탭의 차례. */
	shown: number;
	onShow: (index: number) => void;
	/** 탭과 패널을 잇는 `id`. */
	idOf: (part: "tab" | "panel", index: number) => string;
}

/** 읽는 화면의 글자 밑줄 탭 막대. */
export function TabList({ items, shown, onShow, idOf }: TabListProps) {
	const list = useRef<HTMLDivElement>(null);
	const move = (event: KeyboardEvent, index: number) => {
		const target = targetOf(event.key, index, items.length);
		if (target === undefined || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		onShow(target);
		list.current?.querySelectorAll<HTMLElement>("[role=tab]")[target]?.focus();
	};
	return (
		<div ref={list} role="tablist" className="monti-block-tabs-bar">
			{items.map(({ key, label }, index) => (
				<button
					key={key}
					type="button"
					role="tab"
					id={idOf("tab", index)}
					className="monti-block-tabs-tab"
					aria-selected={index === shown}
					aria-controls={idOf("panel", index)}
					tabIndex={index === shown ? 0 : -1}
					onClick={() => onShow(index)}
					onKeyDown={(event) => move(event, index)}
				>
					{label}
				</button>
			))}
		</div>
	);
}
