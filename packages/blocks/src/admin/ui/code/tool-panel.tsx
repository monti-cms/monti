"use client";

import { type Anchor, Anchored } from "@monti-cms/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";

export interface ToolPanelProps {
	anchor: Anchor | null;
	/** 눌러도 닫지 않을 바깥의 것(여는 버튼 · 줄 번호). */
	keeps: (target: Element) => boolean;
	/** `restore`면 열기 전의 자리로 초점을 돌려준다(Escape). */
	onClose: (restore: boolean) => void;
	children: ReactNode;
}

/** 코드 가까이에 떠서 초점을 받는 판의 여닫기. 열면 첫 칸으로 가고, Escape와 바깥 누름으로 닫힌다. */
export function ToolPanel({ anchor, keeps, onClose, children }: ToolPanelProps) {
	const box = useRef<HTMLDivElement>(null);
	/** `Anchored`는 뜰 자리를 잰 다음에야 담긴 것을 그린다. */
	const [isPlaced, setPlaced] = useState(false);
	const live = useRef({ keeps, onClose });
	live.current = { keeps, onClose };
	useEffect(() => {
		if (!isPlaced) return;
		const frame = requestAnimationFrame(() =>
			box.current?.querySelector<HTMLElement>("input, button, [role=checkbox]")?.focus({ preventScroll: true }),
		);
		return () => cancelAnimationFrame(frame);
	}, [isPlaced]);
	useEffect(() => {
		const press = ({ target }: PointerEvent) => {
			if (!(target instanceof Element) || box.current?.contains(target) || live.current.keeps(target)) return;
			live.current.onClose(false);
		};
		const dismiss = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.isComposing) return;
			// 이 판만 닫는다. 화면의 다른 것은 이 Escape를 받지 않는다.
			event.preventDefault();
			event.stopPropagation();
			live.current.onClose(true);
		};
		document.addEventListener("pointerdown", press, true);
		document.addEventListener("keydown", dismiss, true);
		return () => {
			document.removeEventListener("pointerdown", press, true);
			document.removeEventListener("keydown", dismiss, true);
		};
	}, []);
	return (
		<Anchored anchor={anchor} place="below-start">
			<div
				ref={(element) => {
					box.current = element;
					if (element) setPlaced(true);
				}}
			>
				{children}
			</div>
		</Anchored>
	);
}
