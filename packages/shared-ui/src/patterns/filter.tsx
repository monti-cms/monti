import type { ReactElement, ReactNode } from "react";
import { ArrowDown, ArrowUp, Close } from "../icons.ts";
import { Caret } from "../primitives/caret.tsx";
import { CutText } from "../primitives/cut-text.tsx";
import { useUiLabels } from "../primitives/labels.tsx";
import { DropdownMenu } from "../primitives/menu.tsx";

/** 정렬된 조건: 캐럿 자리에 ↑(오름차순) · ↓(내림차순), 이름은 잉크. */
export type FilterSort = "asc" | "desc";

export interface FilterButtonProps {
	/** 조건의 이름("종류", "태그"). 이름표라 자르지 않고 줄을 바꾼다. */
	label: ReactNode;
	/** 누르면 여는 메뉴의 행들. 없으면 정렬만 하는 버튼이다(`onClick`). */
	menu?: ReactNode;
	sort?: FilterSort;
	disabled?: boolean;
	onClick?: () => void;
	/** 메뉴가 연 것의 어느 끝에 맞을지(오른쪽 끝 열은 `end`). */
	align?: "start" | "end";
}

function withMenu(trigger: ReactElement, menu: ReactNode, align: "start" | "end") {
	if (menu === undefined) return trigger;
	return (
		<DropdownMenu trigger={trigger} align={align}>
			{menu}
		</DropdownMenu>
	);
}

/**
 * 거르기 줄과 열 이름 줄의 꺼진 조건: 12px 500 흐린 이름과 2px 뒤의 캐럿. 24px 상자(6px 모서리)가 시작 선에서 시작하고
 * 글자는 그 안 8px(표의 열 머리에서는 칸의 글자 x)에 선다. 가리키면 그 상자가 바탕이다.
 */
export function FilterButton({ label, menu, sort, disabled, onClick, align = "start" }: FilterButtonProps) {
	const button = (
		<button type="button" className="mt-filter-btn" data-sort={sort} disabled={disabled} onClick={onClick}>
			<span className="mt-filter-name">{label}</span>
			{sort ? (
				<span className="mt-filter-sort" aria-hidden="true">
					{sort === "asc" ? <ArrowUp /> : <ArrowDown />}
				</span>
			) : (
				menu !== undefined && <Caret />
			)}
		</button>
	);
	return withMenu(button, menu, align);
}

export interface FilterChipProps {
	/** 조건의 이름. `named`이면 값 앞에 흐리게 보이고, 아니면 화면 읽기에만 있다. */
	label: string;
	/** 켜진 값("초안", "김하늘"). 값이라 자리가 모자라면 "…"로 잘리고 가리키면 온전히 말한다. */
	value: ReactNode;
	named?: boolean;
	/** 필터를 끈다(끝의 ×). */
	onClear?: () => void;
	/** ×의 이름. 없으면 `UiLabels.clearFilter`. */
	clearLabel?: string;
	/** 칩을 누르면 여는 그 조건의 메뉴. */
	menu?: ReactNode;
	align?: "start" | "end";
}

/**
 * 켜진 조건: 꺼진 이름이 서던 자리에 그대로 선 24px 칩(`bg-selected`). 점은 없다: 바탕이 켜졌음을 말한다.
 * 글자는 꺼졌을 때의 이름과 같은 x · y에 서고, 바탕은 시작 선 왼쪽으로 나가지 않는다.
 */
export function FilterChip({ label, value, named, onClear, clearLabel, menu, align = "start" }: FilterChipProps) {
	const labels = useUiLabels();
	const open = (
		<button type="button" className="mt-filter-chip-open">
			{named ? <span className="mt-filter-chip-name">{label} ·</span> : <span className="mt-sr-only">{label} </span>}
			<CutText>{value}</CutText>
		</button>
	);
	return (
		<span className="mt-filter-chip">
			{withMenu(open, menu, align)}
			{onClear && (
				<button
					type="button"
					className="mt-filter-chip-clear"
					aria-label={clearLabel ?? `${labels.clearFilter}: ${label}`}
					onClick={onClear}
				>
					<Close aria-hidden="true" />
				</button>
			)}
		</span>
	);
}
