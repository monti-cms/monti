"use client";

import type { EditorMarkEditorProps } from "@monti-cms/admin";
import { useState } from "react";
import { isComposing } from "./inline-text";
import type { TooltipAttrs } from "./tooltip-mark";

/** 툴팁의 설명을 적는 두 줄 칸. */
export function TooltipEditor({ attrs, active, apply, remove, close }: EditorMarkEditorProps<TooltipAttrs>) {
	const [text, setText] = useState(attrs.text ?? "");
	const [error, setError] = useState("");
	const submit = () => {
		if (text.trim() === "") setError("설명을 적어 주세요");
		else if (apply({ text })) close();
		else setError("적용하지 못했습니다");
	};
	return (
		<div className="monti-block-tooltip-editor">
			<textarea
				rows={2}
				value={text}
				aria-label="툴팁 설명"
				placeholder="설명"
				aria-invalid={error !== "" || undefined}
				onChange={(event) => {
					setText(event.target.value);
					setError("");
				}}
				onKeyDown={(event) => {
					if (event.key !== "Enter" || event.shiftKey || isComposing(event)) return;
					event.preventDefault();
					submit();
				}}
			/>
			{error ? <p role="alert">{error}</p> : null}
			<div>
				{active ? (
					<button type="button" onClick={remove}>
						제거
					</button>
				) : null}
				<button type="button" data-primary="" onClick={submit}>
					적용
				</button>
			</div>
		</div>
	);
}
