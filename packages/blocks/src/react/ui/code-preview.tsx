"use client";

import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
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

interface PreviewProps {
	/** 보일 줄. 비어 있으면 닫혀 있다. */
	lines: readonly PreviewLine[];
	anchor: RefObject<HTMLElement | null>;
	/** "코드 전체 보기"를 눌렀을 때. */
	onJump: () => void;
	onClose: () => void;
}

const JumpButton = ({ onClick }: { onClick: () => void }) => (
	<button type="button" className="monti-block-code-action" onClick={onClick}>
		코드 전체 보기
	</button>
);

/** 글자 곁에 뜨는 미리보기. 마우스를 그 위로 옮기는 동안에는 열려 있다. */
export function PreviewPopover({ lines, anchor, onJump, onClose, onKeep }: PreviewProps & { onKeep: () => void }) {
	const popover = usePopover<HTMLElement>(lines.length > 0, anchor);
	if (lines.length === 0) return null;
	return createPortal(
		<section
			ref={popover}
			popover="manual"
			aria-label="연결된 코드"
			className="monti-block-code-popover"
			onPointerEnter={onKeep}
			onPointerLeave={onClose}
			// 안을 눌러도 글자의 초점이 남게 한다. 초점을 잃으면 누르는 사이에 닫힌다.
			onMouseDown={(event) => event.preventDefault()}
		>
			<PreviewLines lines={lines} />
			<div className="monti-block-code-actions">
				<JumpButton onClick={onJump} />
			</div>
		</section>,
		themeRoot(anchor.current),
	);
}

/** 터치 기기의 화면 아래에서 뜨는 미리보기. */
export function PreviewSheet({ lines, anchor, onJump, onClose }: PreviewProps) {
	const sheet = useRef<HTMLDialogElement>(null);
	const isOpen = lines.length > 0;
	useEffect(() => {
		if (isOpen) sheet.current?.showModal();
	}, [isOpen]);
	if (!isOpen) return null;
	const close = () => sheet.current?.close();
	return createPortal(
		<dialog ref={sheet} aria-label="연결된 코드" className="monti-block-code-sheet" onClose={onClose}>
			<PreviewLines lines={lines} />
			<div className="monti-block-code-actions">
				<button type="button" className="monti-block-code-action" onClick={close}>
					닫기
				</button>
				<JumpButton
					onClick={() => {
						close();
						onJump();
					}}
				/>
			</div>
		</dialog>,
		themeRoot(anchor.current),
	);
}

/** 화면 아래에 떠 있는 "읽던 곳으로" 단추. */
export const ReturnButton = ({ anchor, onClick }: { anchor: Element | null; onClick: () => void }): ReactNode =>
	createPortal(
		<button type="button" className="monti-block-code-action monti-block-code-return" onClick={onClick}>
			읽던 곳으로
		</button>,
		themeRoot(anchor),
	);
