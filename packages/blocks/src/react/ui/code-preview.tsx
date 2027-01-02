"use client";

import {
	type ComponentProps,
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
	type RefObject,
	useEffect,
	useRef,
} from "react";
import { createPortal } from "react-dom";
import { type LabelProps, labelOf } from "../labels";
import { CodeTokenText, digitsStyle } from "./code-pieces";
import type { PreviewLine } from "./code-ref-dom";
import { usePopover } from "./use-popover";

/** 띄우는 것이 `anchor`가 있는 곳의 화면 모드를 따르도록, 모드를 정한 가장 가까운 요소에 붙인다. */
function themeRoot(anchor: Element | null): Element {
	const themed = anchor?.closest(".dark, .light, [data-theme]");
	return themed && themed !== document.documentElement ? themed : document.body;
}

/** 연결된 줄과 앞뒤 줄. */
const PreviewLines = ({ lines }: { lines: readonly PreviewLine[] }) => (
	<pre className="monti-block-code-pre monti-block-code-preview">
		<code style={digitsStyle(lines.at(-1)?.number ?? 1)}>
			{lines.map(({ number, isLinked, tokens }) => (
				<span
					key={number}
					className="monti-block-code-line"
					data-line={number}
					data-focused={isLinked ? "" : undefined}
				>
					{tokens.map((token, index) => (
						<CodeTokenText key={String(index)} token={token} />
					))}
					{"\n"}
				</span>
			))}
		</code>
	</pre>
);

interface PreviewProps extends LabelProps {
	/** 보일 줄. 비어 있으면 닫혀 있다. */
	lines: readonly PreviewLine[];
	anchor: RefObject<HTMLElement | null>;
	/** "코드 전체 보기"를 눌렀을 때. */
	onJump: (event: MouseEvent) => void;
	onClose: () => void;
}

const JumpButton = ({
	labels,
	...props
}: Pick<ComponentProps<"button">, "ref" | "onClick" | "onKeyDown"> & LabelProps) => (
	<button type="button" className="monti-block-code-action" {...props}>
		{labelOf(labels, "viewCode")}
	</button>
);

interface PopoverProps extends PreviewProps {
	jumpButton: RefObject<HTMLButtonElement | null>;
	onKeep: () => void;
}

/** 글자 곁에 뜨는 미리보기. 마우스나 초점이 그 안에 있는 동안에는 열려 있다. */
export function PreviewPopover({ lines, anchor, jumpButton, onJump, onClose, onKeep, labels }: PopoverProps) {
	const popover = usePopover<HTMLElement>(lines.length > 0, anchor);
	if (lines.length === 0) return null;
	/** 띄운 것은 문서 끝에 있다. `Tab`이 글자의 앞뒤로 이어지도록 초점을 먼저 글자로 옮긴다. */
	const returnFocus = (event: KeyboardEvent) => {
		if (event.key !== "Tab") return;
		if (event.shiftKey) event.preventDefault();
		anchor.current?.focus();
	};
	return createPortal(
		<section
			ref={popover}
			popover="manual"
			aria-label={labelOf(labels, "linkedCode")}
			className="monti-block-code-popover"
			onPointerEnter={onKeep}
			onPointerLeave={onClose}
			onBlur={onClose}
			// 안을 눌러도 글자의 초점이 남게 한다. 초점을 잃으면 누르는 사이에 닫힌다.
			onMouseDown={(event) => event.preventDefault()}
		>
			<PreviewLines lines={lines} />
			<div className="monti-block-code-actions">
				<JumpButton labels={labels} ref={jumpButton} onClick={onJump} onKeyDown={returnFocus} />
			</div>
		</section>,
		themeRoot(anchor.current),
	);
}

/** 터치 기기의 화면 아래에서 뜨는 미리보기. */
export function PreviewSheet({ lines, anchor, onJump, onClose, labels }: PreviewProps) {
	const sheet = useRef<HTMLDialogElement>(null);
	const isOpen = lines.length > 0;
	useEffect(() => {
		if (isOpen) sheet.current?.showModal();
	}, [isOpen]);
	if (!isOpen) return null;
	const close = () => sheet.current?.close();
	return createPortal(
		<dialog ref={sheet} aria-label={labelOf(labels, "linkedCode")} className="monti-block-code-sheet" onClose={onClose}>
			<PreviewLines lines={lines} />
			<div className="monti-block-code-actions">
				<button type="button" className="monti-block-code-action" onClick={close}>
					{labelOf(labels, "closePreview")}
				</button>
				<JumpButton
					labels={labels}
					onClick={(event) => {
						close();
						onJump(event);
					}}
				/>
			</div>
		</dialog>,
		themeRoot(anchor.current),
	);
}

/** 코드로 옮겨 간 한 번. 옮겨 갈 때마다 새 값이다. */
export interface Jump {
	isKeyboard: boolean;
}

interface ReturnButtonProps extends LabelProps {
	anchor: Element | null;
	/** 키보드로 옮겨 갔으면 이 단추가 초점을 이어받아, 곧바로 돌아갈 수 있다. */
	jump: Jump;
	onClick: () => void;
}

/** 화면 아래에 떠 있는 "읽던 곳으로" 단추. */
export function ReturnButton({ anchor, jump, onClick, labels }: ReturnButtonProps): ReactNode {
	const button = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (jump.isKeyboard) button.current?.focus({ preventScroll: true });
	}, [jump]);
	return createPortal(
		<button ref={button} type="button" className="monti-block-code-action monti-block-code-return" onClick={onClick}>
			{labelOf(labels, "returnToReading")}
		</button>,
		themeRoot(anchor),
	);
}
