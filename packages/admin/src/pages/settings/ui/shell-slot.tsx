import { type ReactNode, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

/** 탭 안에서 화면 틀(`PageShell`)의 자리(오른쪽 패널 · 머리 오른쪽)를 빌려 쓰는 약속. */
export interface ShellSlot {
	host: HTMLElement | null;
	/** 자리가 열려 있는지. */
	open: boolean;
	setOpen: (open: boolean) => void;
}

/** 화면 틀이 쥐는 쪽. `node`를 틀의 자리에, `slot`을 탭에 넘긴다. */
export function useShellSlot(): { node: ReactNode; slot: ShellSlot } {
	const [open, setOpen] = useState(false);
	const [host, setHost] = useState<HTMLElement | null>(null);
	return {
		node: open ? <div ref={setHost} className="contents" /> : undefined,
		slot: { host, open, setOpen },
	};
}

/** 탭이 쓰는 쪽. 이것이 서 있는 동안 그 자리가 열리고 `children`이 거기에 그려진다. */
export function InShell({ slot: { host, setOpen }, children }: { slot: ShellSlot; children: ReactNode }) {
	useLayoutEffect(() => {
		setOpen(true);
		return () => setOpen(false);
	}, [setOpen]);
	return host ? createPortal(children, host) : null;
}
