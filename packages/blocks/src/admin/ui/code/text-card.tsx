"use client";

import { Input } from "@monti-cms/ui";
import { useEffect, useRef, useState } from "react";
import { isComposing } from "../inline-text";

export interface TextCardProps {
	label: string;
	value: string;
	/** 글을 적는다. 비워서 내면 빈 글이다. */
	onCommit: (value: string) => void;
	onClose: () => void;
}

/** 글 한 줄을 고치는 칸. Enter나 칸을 떠날 때 적고, Escape는 적지 않고 닫는다. */
export function TextCard({ label, value, onCommit, onClose }: TextCardProps) {
	const [text, setText] = useState(value);
	const live = useRef({ text, value, onCommit, isDone: false });
	Object.assign(live.current, { text, value, onCommit });
	const commit = () => {
		const { current } = live;
		if (current.isDone || current.text === current.value) return;
		current.isDone = true;
		current.onCommit(current.text.trim());
	};
	const leave = useRef(commit);
	// 바깥을 눌러 칸이 초점을 잃기 전에 사라져도 적은 글은 남긴다.
	useEffect(() => leave.current, []);
	return (
		<Input
			aria-label={label}
			placeholder={label}
			value={text}
			onChange={(event) => {
				live.current.isDone = false;
				setText(event.target.value);
			}}
			onBlur={commit}
			onKeyDown={(event) => {
				// 저장 단축키가 아직 적지 않은 글을 빠뜨리지 않게 한다.
				if (event.metaKey || event.ctrlKey) commit();
				if (isComposing(event)) return;
				if (event.key === "Escape") live.current.isDone = true;
				if (event.key !== "Enter") return;
				event.preventDefault();
				commit();
				onClose();
			}}
		/>
	);
}
