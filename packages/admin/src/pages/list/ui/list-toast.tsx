import { Button, Toast } from "@monti-cms/ui";
import { useEffect, useRef } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Notice } from "../../../shared/lib/use-notice.ts";

export interface ListUndo {
	ids: readonly string[];
	/** 발행된 글이나 폴더를 휴지통으로 보냈으면 되돌릴 때 발행본이 비워지고 초안으로 돌아간다(`TRH-RST-1`). */
	toDraft: boolean;
}

export interface ListToastProps {
	notice: Notice<ListUndo>;
	pending: boolean;
	onUndo: () => Promise<void>;
}

/** 목록 쓰기 작업의 결과 토스트. 휴지통으로 보낸 결과에는 되돌리기 버튼이 붙는다. */
export function ListToast({ notice, pending, onUndo }: ListToastProps) {
	const m = useMessages();
	const undoBtnRef = useRef<HTMLButtonElement>(null);

	// 되돌리기 가능한 휴지통 토스트가 떠 있을 때 ⌘Z/Ctrl+Z로 즉시 복원하고, 행 소실로 body에 떨어진 포커스를 되돌리기 버튼으로 옮긴다.
	const hasUndo = Boolean(notice.undo && notice.undo.ids.length > 0);
	useEffect(() => {
		if (!hasUndo) return;
		const raf = requestAnimationFrame(() => {
			if (document.activeElement === document.body) undoBtnRef.current?.focus();
		});
		const onKeyDown = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.key.toLowerCase() !== "z") return;
			const target = event.target as HTMLElement | null;
			if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
			event.preventDefault();
			void onUndo();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [onUndo, hasUndo]);

	return (
		<Toast>
			<span>{notice.message}</span>
			{hasUndo ? (
				<Button ref={undoBtnRef} variant="secondary" size="sm" disabled={pending} onClick={onUndo}>
					{m.list.undo}
				</Button>
			) : null}
		</Toast>
	);
}
