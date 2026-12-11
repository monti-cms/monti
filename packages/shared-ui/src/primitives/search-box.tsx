import { Input as BaseInput } from "@base-ui/react/input";
import { type KeyboardEvent, useRef } from "react";
import { Close, Search } from "../icons.ts";
import { useUiLabels } from "./labels.tsx";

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
}: SearchBoxProps) {
	const labels = useUiLabels();
	const input = useRef<HTMLInputElement>(null);
	return (
		<div className="mt-search" data-width={width}>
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
