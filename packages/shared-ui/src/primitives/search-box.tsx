import { Input as BaseInput } from "@base-ui/react/input";
import { type KeyboardEvent, useRef } from "react";
import { Close, Search } from "../icons.ts";
import { Caret } from "./caret.tsx";
import { CutText } from "./cut-text.tsx";
import { useUiLabels } from "./labels.tsx";
import { DropdownMenu, MenuRadioGroup, MenuRadioItem, MenuSeparator } from "./menu.tsx";

/** 고를 수 있는 찾을 곳 하나. */
export interface SearchChoice<T extends string = string> {
	value: T;
	label: string;
}

export interface SearchBoxProps {
	value: string;
	onValueChange: (value: string) => void;
	/** 칸이 비었을 때의 자리 글자(규칙이나 조건은 쓰지 않는다). */
	placeholder?: string;
	/** 화면 읽기 이름(자리 글자와 다를 때, 또는 자리 글자가 없을 때). */
	label: string;
	/** ×의 이름. 없으면 UiLabels의 `clear`. */
	clearLabel?: string;
	/** `md` 320px(기본) 또는 담은 것의 폭을 채우는 `full`. */
	width?: "md" | "full";
	autoFocus?: boolean;
	onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
	/** 글의 어느 부분에서 찾을지(전체 · 제목 · 주소 · 본문). 있으면 알약 앞에 칩이 서고 그 메뉴에서 고른다. 첫 것이 "전체"다. */
	targets?: readonly SearchChoice[];
	target?: string;
	onTargetChange?: (target: string) => void;
	/** 어느 폴더에서 찾을지(연 폴더 · 모든 폴더). 폴더 안에서만 준다. 같은 칩의 메뉴에서 선 위에 온다. */
	scopes?: readonly SearchChoice[];
	scope?: string;
	onScopeChange?: (scope: string) => void;
	/** 칩의 화면 읽기 이름("찾을 곳"). */
	pickerLabel?: string;
}

/** 칩이 말하는 것: 폴더가 있으면 폴더, 찾을 곳이 "전체"가 아니면 그것(폴더 뒤에 " · "). 폴더가 없으면 늘 찾을 곳. */
function pickedWords(
	targets: readonly SearchChoice[] | undefined,
	target: string | undefined,
	scopes: readonly SearchChoice[] | undefined,
	scope: string | undefined,
): string {
	const part = targets?.find((each) => each.value === target) ?? targets?.[0];
	const place = scopes?.find((each) => each.value === scope) ?? scopes?.[0];
	if (!place) return part?.label ?? "";
	return [place.label, part && part !== targets?.[0] ? part.label : undefined].filter(Boolean).join(" · ");
}

/**
 * 페이지의 검색 알약: 돋보기, 검색어, 글이 있으면 끝의 ×(글을 지우고 칸에 포커스를 돌려준다). 32px 알약이고 바탕은 `bg-muted`.
 * ×는 알약과 같은 모양 계열(둥근 24px)로 알약 끝에서 4px 안에 서서 둘레가 같은 간격이다. ×가 나타나도 칸의 폭은 그대로다.
 */
export function SearchBox({
	value,
	onValueChange,
	placeholder,
	label,
	clearLabel,
	width = "md",
	autoFocus,
	onKeyDown,
	targets,
	target,
	onTargetChange,
	scopes,
	scope,
	onScopeChange,
	pickerLabel,
}: SearchBoxProps) {
	const labels = useUiLabels();
	const input = useRef<HTMLInputElement>(null);
	const words = pickedWords(targets, target, scopes, scope);
	const picker = words !== "" && (
		<DropdownMenu
			trigger={
				<button
					type="button"
					className="mt-search-picker"
					aria-label={pickerLabel === undefined ? undefined : `${words}, ${pickerLabel}`}
				>
					<CutText>{words}</CutText>
					<Caret />
				</button>
			}
		>
			{scopes && scopes.length > 0 && (
				<MenuRadioGroup value={scope ?? scopes[0].value} onValueChange={(next) => onScopeChange?.(next)}>
					{scopes.map((each) => (
						<MenuRadioItem key={each.value} value={each.value}>
							{each.label}
						</MenuRadioItem>
					))}
				</MenuRadioGroup>
			)}
			{scopes && scopes.length > 0 && targets && targets.length > 0 && <MenuSeparator />}
			{targets && targets.length > 0 && (
				<MenuRadioGroup value={target ?? targets[0].value} onValueChange={(next) => onTargetChange?.(next)}>
					{targets.map((each) => (
						<MenuRadioItem key={each.value} value={each.value}>
							{each.label}
						</MenuRadioItem>
					))}
				</MenuRadioGroup>
			)}
		</DropdownMenu>
	);
	return (
		<div className="mt-search" data-width={width} data-picker={picker ? "" : undefined}>
			{picker}
			<span className="mt-icon mt-search-icon" aria-hidden="true">
				<Search />
			</span>
			<BaseInput
				ref={input}
				type="search"
				className="mt-search-input mt-text-body"
				value={value}
				onValueChange={(next) => onValueChange(next)}
				placeholder={placeholder}
				aria-label={label}
				autoFocus={autoFocus}
				onKeyDown={onKeyDown}
			/>
			<button
				type="button"
				className="mt-search-clear"
				aria-label={clearLabel ?? labels.clear}
				hidden={value === ""}
				onClick={() => {
					onValueChange("");
					input.current?.focus();
				}}
			>
				<span className="mt-icon">
					<Close />
				</span>
			</button>
		</div>
	);
}
