"use client";

import type { EditorBlockViewProps } from "@monti-cms/admin";
import { Button, Textarea } from "@monti-cms/ui";
import { type ChangeEvent, type CompositionEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ProblemCard } from "../../react/ui/problem-card";

export type SourceProps = EditorBlockViewProps<{ source: string }>;

/**
 * 글(`attrs.source`)로 고치는 블록의 상태. 친 글은 바로 문서에 적는다. 한글을 조합하는 동안에는 적지 않고, 조합이 끝나면 한 번에 적는다. 되돌리기처럼
 * 밖에서 바뀐 글은 따라간다.
 */
export function useSource({ attrs: { source }, setAttrs }: SourceProps) {
	const [text, setText] = useState(source);
	const [isOpen, setOpen] = useState(false);
	const composing = useRef(false);
	/** 마지막으로 적거나 받은 글. */
	const known = useRef(source);
	useEffect(() => {
		known.current = source;
		if (!composing.current) setText(source);
	}, [source]);

	const take = (next: string) => {
		setText(next);
		if (composing.current || next === known.current) return;
		if (setAttrs({ source: next })) known.current = next;
	};
	return {
		text,
		isBlank: text.trim() === "",
		isOpen,
		setOpen,
		field: {
			value: text,
			onChange: (event: ChangeEvent<HTMLTextAreaElement>) => take(event.target.value),
			onCompositionStart: () => {
				composing.current = true;
			},
			onCompositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => {
				composing.current = false;
				take(event.currentTarget.value);
			},
			// 문서가 받아 주지 않은 글은 칸을 떠날 때 문서의 글로 돌아간다.
			onBlur: () => setText(known.current),
		},
	};
}

/** `value`가 없는 동안, `keep`이면 앞서 있던 것. */
export function useKept<T>(value: T | undefined, keep: boolean): T | undefined {
	const [last, setLast] = useState(value);
	if (value !== undefined && value !== last) setLast(value);
	return value ?? (keep ? last : undefined);
}

export interface SourceEditorProps {
	source: ReturnType<typeof useSource>;
	/** 블록의 이름(`차트`). */
	name: string;
	/** 본문에서 이 블록을 골랐는지. */
	selected: boolean;
	/** 그린 결과. */
	children: ReactNode;
	/** 그리지 못한 까닭들. */
	problems: readonly string[];
}

/** 위에는 그린 결과, 펼치면 그 아래에 소스를 고치는 칸. 결과를 누르거나 `소스`를 누르면 펼쳐진다. */
export function SourceEditor({ source, name, selected, children, problems }: SourceEditorProps) {
	const { isBlank, isOpen, setOpen, field } = source;
	const root = useRef<HTMLDivElement>(null);
	const view = useRef<HTMLDivElement>(null);
	const wasOpen = useRef(false);

	useEffect(() => {
		// 결과 안에는 제 일이 있는 요소(차트의 막대)도 있어, 어디를 눌러도 바깥에서 받는다. 키보드로는 `소스` 단추로 연다.
		const element = view.current;
		const open = () => setOpen(true);
		element?.addEventListener("click", open);
		return () => element?.removeEventListener("click", open);
	}, [setOpen]);
	useEffect(() => {
		// 여닫으면 누른 것이 사라지므로 초점을 이어 준다.
		if (isOpen) root.current?.querySelector("textarea")?.focus();
		else if (wasOpen.current) root.current?.querySelector<HTMLElement>("[data-source-toggle]")?.focus();
		wasOpen.current = isOpen;
	}, [isOpen]);

	const problem = !isBlank && problems.length > 0 ? <ProblemCard lines={problems} /> : null;
	return (
		<div ref={root} className="monti-block monti-block-sourced">
			<div ref={view} className="monti-block-sourced-view">
				{children}
				{isOpen ? null : problem}
				{isBlank ? <div className="monti-block-sourced-empty">빈 {name}</div> : null}
			</div>
			{isOpen ? (
				<div className="monti-block-sourced-panel">
					<Textarea
						aria-label={`${name} 소스`}
						spellCheck={false}
						aria-invalid={problem ? true : undefined}
						{...field}
					/>
					{problem}
					<Button variant="quiet" size="xs" onClick={() => setOpen(false)}>
						접기
					</Button>
				</div>
			) : (
				<div className="monti-block-sourced-corner">
					<div className="monti-block-tools" data-active={selected || undefined}>
						<Button data-source-toggle="" variant="quiet" size="xs" aria-expanded={false} onClick={() => setOpen(true)}>
							소스
						</Button>
					</div>
				</div>
			)}
		</div>
	);
}
