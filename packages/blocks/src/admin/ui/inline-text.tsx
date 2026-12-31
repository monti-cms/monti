"use client";

import { type KeyboardEvent, useEffect, useState } from "react";

/** 이만큼 입력이 멎으면 문서에 적는다. 한 글자마다 적으면 되돌리기도 한 글자씩이 된다. */
const PAUSE = 500;

/** 입력기가 글자를 조합하는 중의 키. Safari는 조합을 끝내는 Enter에 `isComposing` 없이 229만 준다. */
export const isComposing = ({ nativeEvent, keyCode }: KeyboardEvent) => nativeEvent.isComposing || keyCode === 229;

export interface InlineTextProps {
	/** 문서에 있는 값. */
	value: string;
	label: string;
	placeholder?: string;
	inputMode?: "decimal";
	/** 이 칸이 보이는 것을 정하는 요소의 `id`. */
	controls?: string;
	/** 문서에 적는다. 받아 주지 않으면 `false`다. */
	onCommit: (value: string) => boolean;
}

/** 본문에서 글자처럼 보이는 입력 칸. 폭은 글만큼이다. 받아 주지 않은 값은 칸을 떠날 때 문서의 값으로 돌아간다. */
export function InlineText({ value, label, placeholder, inputMode, controls, onCommit }: InlineTextProps) {
	/** 아직 문서에 없는 글. 없으면 문서의 값을 보인다. */
	const [draft, setDraft] = useState<string | null>(null);
	const [composing, setComposing] = useState(false);
	const [known, setKnown] = useState(value);
	if (known !== value) {
		setKnown(value);
		setDraft(null);
	}
	const shown = draft ?? value;
	const isDirty = draft !== null && draft !== value;

	useEffect(() => {
		if (!isDirty || composing) return;
		const timer = setTimeout(() => onCommit(draft), PAUSE);
		return () => clearTimeout(timer);
	}, [draft, isDirty, composing, onCommit]);

	const leave = () => {
		if (!isDirty || !onCommit(draft)) setDraft(null);
	};
	return (
		<span className="monti-block-inline" data-value={shown || placeholder}>
			<input
				value={shown}
				size={1}
				aria-label={label}
				placeholder={placeholder}
				inputMode={inputMode}
				aria-controls={controls}
				onChange={(event) => setDraft(event.target.value)}
				onCompositionStart={() => setComposing(true)}
				onCompositionEnd={() => setComposing(false)}
				onBlur={leave}
				onKeyDown={(event) => {
					// 저장 단축키가 아직 적지 않은 글을 빠뜨리지 않게 한다. 조합하던 글자도 넣는다.
					if ((event.metaKey || event.ctrlKey) && isDirty) onCommit(draft);
					if (event.key === "Enter" && !isComposing(event)) event.currentTarget.blur();
				}}
			/>
		</span>
	);
}
