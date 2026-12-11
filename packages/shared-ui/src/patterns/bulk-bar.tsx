import { type ReactNode, useEffect, useRef } from "react";
import { Close, OverflowMenuHorizontal } from "../icons.ts";
import { IconButton } from "../primitives/icon-button.tsx";
import { useUiLabels } from "../primitives/labels.tsx";
import { DropdownMenu } from "../primitives/menu.tsx";
import { Separator } from "../primitives/separator.tsx";
import { TextButton } from "../primitives/text-button.tsx";
import { SelectAll, type SelectAllProps } from "./table.tsx";

export interface BulkBarProps {
	/** 굵은 개수("3개 선택"). 막대의 이름이기도 하다. */
	label: string;
	/** 가장 많이 쓰는 동작: 작은 ghost 버튼(`Button variant="ghost" size="sm"`)과 메뉴 버튼. */
	children?: ReactNode;
	/** 나머지를 담은 ⋯의 메뉴 행들. 위험한 것은 구분선 뒤 맨 끝에 빨강으로. */
	more?: ReactNode;
	/** 고른 것을 모두 푼다(끝의 흐린 글자 버튼, Esc). */
	onClear: () => void;
	clearLabel?: string;
	/**
	 * `head`(기본): 표의 열 이름 줄을 같은 자리 · 같은 높이로 대신한다(`TableHeader` 안에, `selectAll`과 `span`을 준다).
	 * `float`: 페이지 아래 20px 위에 가운데로 뜨는 막대(떠 있는 면, 10px 모서리, 안의 버튼 6px).
	 */
	place?: "head" | "float";
	/** 체크 열의 전체 고르기(행 체크와 같은 세로선). */
	selectAll?: SelectAllProps;
	/** 표의 열 수(체크 열 포함): 막대가 머리 줄 하나를 차지한다. */
	span?: number;
}

/** 입력란, 메뉴, 대화상자, 옆 패널 안의 Esc는 그것의 것이다. */
const OWN_ESCAPE =
	"input, textarea, select, [contenteditable], [role=menu], [role=menuitem], [role=dialog], [role=alertdialog], [role=listbox], [role=combobox], aside";

/** Esc로 고른 것을 푼다(다른 것이 이미 Esc를 썼으면 풀지 않는다). */
function useEscapeClears(onClear: () => void) {
	const clear = useRef(onClear);
	clear.current = onClear;
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
			if (event.target instanceof Element && event.target.closest(OWN_ESCAPE)) return;
			clear.current();
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, []);
}

/**
 * 행을 고른 동안의 일괄 막대: 굵은 개수, 선, 동작, ⋯, 끝의 "선택 해제". `head`는 열 이름 줄의 자리와 높이(36px)를 그대로 써서
 * 아래 행이 움직이지 않는다.
 */
export function BulkBar({
	label,
	children,
	more,
	onClear,
	clearLabel,
	place = "head",
	selectAll,
	span = 1,
}: BulkBarProps) {
	const labels = useUiLabels();
	useEscapeClears(onClear);
	const clearWords = clearLabel ?? labels.clearSelection;
	const moreMenu = more !== undefined && (
		<DropdownMenu
			trigger={
				<IconButton label={labels.more} size="sm">
					<OverflowMenuHorizontal />
				</IconButton>
			}
		>
			{more}
		</DropdownMenu>
	);
	if (place === "float")
		return (
			<div className="mt-bulk-float" role="toolbar" aria-label={label} data-shape="square">
				<span className="mt-bulk-label">{label}</span>
				{children}
				{moreMenu}
				<IconButton label={clearWords} size="sm" onClick={onClear}>
					<Close />
				</IconButton>
			</div>
		);
	const content = (
		<div className="mt-bulk" role="toolbar" aria-label={label}>
			<span className="mt-bulk-label">{label}</span>
			{(children !== undefined || moreMenu) && <Separator orientation="vertical" length="control" flush />}
			{children}
			{children !== undefined && moreMenu && <Separator orientation="vertical" length="control" flush />}
			{moreMenu}
			<span className="mt-bulk-clear">
				<TextButton variant="quiet" onClick={onClear}>
					{clearWords}
				</TextButton>
			</span>
		</div>
	);
	return (
		<>
			{selectAll && <SelectAll {...selectAll} />}
			<th className="mt-bulk-cell mt-table-col" colSpan={Math.max(1, span - (selectAll ? 1 : 0))} scope="colgroup">
				{content}
			</th>
		</>
	);
}
