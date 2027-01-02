"use client";

import type { MarkRenderProps } from "@monti-cms/render";
import { type KeyboardEvent, type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { codeRef } from "../../marks";
import type { LabelProps } from "../labels";
import { type Jump, PreviewPopover, PreviewSheet, ReturnButton } from "./code-preview";
import {
	type CodeRefSource,
	findLines,
	focusLines,
	isOnScreen,
	type PreviewLine,
	previewOf,
	revealLines,
} from "./code-ref-dom";
import { useTouch } from "./use-media";
import { useReturnSpot } from "./use-return-spot";

export type { CodeRefSource };
export type CodeRefProps = MarkRenderProps<z.input<typeof codeRef.attrs>> & CodeRefSource & LabelProps;

/** 미리보기를 여는 때와 닫는 때, 옮겨 간 줄을 강조해 두는 시간(ms). */
const OPEN_AFTER = 200;
const CLOSE_AFTER = 150;
const FOCUS_FOR = 2500;

const CLOSED: readonly PreviewLine[] = [];

const isFocused = (element: Element | null) => element !== null && document.activeElement === element;

/** 앞서 맡긴 일을 물리고 새로 맡기는 타이머. 화면에서 내려가면 맡긴 일을 버린다. */
function useTimer() {
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const cancel = useCallback(() => clearTimeout(timer.current), []);
	const after = useCallback(
		(delay: number, run: () => void) => {
			cancel();
			timer.current = setTimeout(run, delay);
		},
		[cancel],
	);
	useEffect(() => cancel, [cancel]);
	return { after, cancel };
}

/** 코드 줄의 강조. 새로 켜면 앞의 것이 꺼진다. `flash`로 켠 것은 마우스가 떠나도(`blur`) 제 시간만큼 남는다. */
function useLineFocus() {
	const undo = useRef<(() => void) | null>(null);
	const isFlashing = useRef(false);
	const { after, cancel } = useTimer();
	const clear = useCallback(() => {
		cancel();
		undo.current?.();
		undo.current = null;
		isFlashing.current = false;
	}, [cancel]);
	useEffect(() => clear, [clear]);
	const focus = (lines: readonly HTMLElement[]) => {
		clear();
		undo.current = focusLines(lines);
	};
	const flash = (lines: readonly HTMLElement[]) => {
		focus(lines);
		isFlashing.current = true;
		after(FOCUS_FOR, clear);
	};
	const blur = () => {
		if (!isFlashing.current) clear();
	};
	return { focus, flash, blur };
}

/**
 * 글에서 코드 줄을 가리키는 연결. 코드가 화면에 보이면 그 자리에서 줄을 강조하고, 보이지 않으면 미리보기를 띄운다. 가리키는 줄이 없으면 그냥
 * 글자다.
 */
export function CodeRef({ attrs, children, blockLinks, scope, labels }: CodeRefProps) {
	const trigger = useRef<HTMLButtonElement>(null);
	const jumpButton = useRef<HTMLButtonElement>(null);
	const isTouch = useTouch();
	const [isBroken, setBroken] = useState(false);
	const [preview, setPreview] = useState(CLOSED);
	const [lastJump, setLastJump] = useState<Jump>({ isKeyboard: false });
	const { focus, flash, blur } = useLineFocus();
	const { after, cancel } = useTimer();
	const { isAway, leave, goBack } = useReturnSpot(trigger);
	const find = () => findLines(attrs, { blockLinks, scope });
	// 코드 블록은 이 글자와 따로 바뀌므로 그릴 때마다 다시 찾는다.
	useEffect(() => setBroken(find().length === 0));
	useEffect(() => {
		if (preview.length === 0) return;
		const close = ({ key }: { key: string }) => {
			if (key !== "Escape") return;
			if (isFocused(jumpButton.current)) trigger.current?.focus();
			// 글자가 초점을 받으면 미리보기를 다시 열려고 한다.
			cancel();
			setPreview(CLOSED);
		};
		document.addEventListener("keydown", close);
		return () => document.removeEventListener("keydown", close);
	}, [preview, cancel]);
	if (isBroken) return children;

	const close = () => {
		cancel();
		setPreview(CLOSED);
	};
	const look = () => {
		const lines = find();
		if (isOnScreen(lines)) focus(lines);
		else after(OPEN_AFTER, () => setPreview(previewOf(find())));
	};
	const lookAway = () => {
		blur();
		after(CLOSE_AFTER, () => !isFocused(jumpButton.current) && close());
	};
	const enterPreview = (event: KeyboardEvent) => {
		if (event.key !== "Tab" || event.shiftKey || !jumpButton.current) return;
		event.preventDefault();
		jumpButton.current.focus();
	};
	const jump = ({ detail }: MouseEvent) => {
		const lines = find();
		// 키보드로 누른 것은 누른 횟수가 0이다.
		setLastJump({ isKeyboard: detail === 0 });
		close();
		leave(lines);
		revealLines(lines);
		flash(lines);
	};
	const press = (event: MouseEvent) => {
		const lines = find();
		if (isOnScreen(lines)) flash(lines);
		else if (isTouch) setPreview(previewOf(lines));
		else jump(event);
	};
	const comeBack = () => {
		goBack();
		// 돌아온 글자가 초점을 받아도 미리보기를 열지 않는다.
		cancel();
	};
	const Preview = isTouch ? PreviewSheet : PreviewPopover;
	return (
		<>
			<button
				ref={trigger}
				type="button"
				className="monti-block-code-ref"
				onPointerEnter={isTouch ? undefined : look}
				onPointerLeave={isTouch ? undefined : lookAway}
				onFocus={isTouch ? undefined : (event) => event.currentTarget.matches(":focus-visible") && look()}
				onBlur={isTouch ? undefined : lookAway}
				onKeyDown={enterPreview}
				onClick={press}
			>
				{children}
			</button>
			<Preview
				lines={preview}
				labels={labels}
				anchor={trigger}
				jumpButton={jumpButton}
				onJump={jump}
				onClose={isTouch ? close : lookAway}
				onKeep={cancel}
			/>
			{isAway ? <ReturnButton anchor={trigger.current} jump={lastJump} onClick={comeBack} labels={labels} /> : null}
		</>
	);
}
