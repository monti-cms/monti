import { SearchInput } from "@monti-cms/ui";
import { type FormEvent, type KeyboardEvent, useEffect, useState } from "react";
import { isComposingKey } from "../lib/keyboard.ts";

export interface HeaderSearchFormProps {
	value: string;
	placeholder: string;
	ariaLabel: string;
	clearLabel?: string;
	onSubmit: (value: string) => void;
}

/** 목록·미디어 상단 헤더 공통 검색 입력 폼(한글 IME 가드 · Escape 초기화 · 빈 값 즉시 반영). */
export function HeaderSearchForm({ value, placeholder, ariaLabel, clearLabel, onSubmit }: HeaderSearchFormProps) {
	const [draft, setDraft] = useState(value);

	useEffect(() => {
		setDraft(value);
	}, [value]);

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSubmit(draft);
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
		if (event.key === "Enter" && isComposingKey(event)) {
			event.preventDefault();
			return;
		}
		// 떠 있는 창이 먼저 쓴 Escape는 받지 않고, 지울 것이 없으면 감싼 화면(대화상자 · 상세 패널)에 넘긴다.
		if (event.key !== "Escape" || event.defaultPrevented || (draft === "" && value === "")) return;
		event.stopPropagation();
		setDraft("");
		if (value.length > 0) onSubmit("");
	};

	return (
		<form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="w-56 min-w-40 max-w-full shrink">
			<SearchInput
				name="q"
				size="md"
				maxLength={200}
				value={draft}
				onValueChange={(next) => {
					setDraft(next);
					if (next.length === 0 && value.length > 0) onSubmit("");
				}}
				placeholder={placeholder}
				aria-label={ariaLabel}
				clearLabel={clearLabel}
			/>
		</form>
	);
}
