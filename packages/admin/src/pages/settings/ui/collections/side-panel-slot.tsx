import { type ReactNode, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

/** 탭 안에서 화면 틀(`PageShell`)의 오른쪽 패널 자리를 빌려 쓰는 약속. */
export interface SidePanelSlot {
	host: HTMLElement | null;
	setOpen: (open: boolean) => void;
}

/** 화면 틀이 쥐는 쪽. `sidePanel`을 `PageShell`에, `slot`을 탭에 넘긴다. */
export function useSidePanelSlot(): { sidePanel: ReactNode; slot: SidePanelSlot } {
	const [open, setOpen] = useState(false);
	const [host, setHost] = useState<HTMLElement | null>(null);
	return {
		sidePanel: open ? <div ref={setHost} className="contents" /> : undefined,
		slot: { host, setOpen },
	};
}

/** 탭이 쓰는 쪽. 이것이 서 있는 동안 오른쪽 자리가 열리고 `children`이 거기에 그려진다. */
export function SidePanel({ slot: { host, setOpen }, children }: { slot: SidePanelSlot; children: ReactNode }) {
	useLayoutEffect(() => {
		setOpen(true);
		return () => setOpen(false);
	}, [setOpen]);
	return host ? createPortal(children, host) : null;
}
