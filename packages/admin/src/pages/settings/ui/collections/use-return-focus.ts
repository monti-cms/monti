import { type MouseEvent, type RefObject, useEffect, useRef } from "react";

/**
 * 필드 패널이 닫혀 초점이 갈 곳을 잃으면 패널을 연 줄이나 추가 버튼으로 되돌린다. 주소로 바로 열었으면 열려 있던 필드의 줄로, 그 줄이
 * 지워졌으면 목록 끝의 `필드 추가`로 간다. 폼 미리보기는 주소로 열었어도 늘 `미리보기` 버튼으로 돌아간다.
 */
export function useReturnFocus({
	panelKey,
	previewButton,
	isShellOpen,
}: {
	/** 패널에 열린 것. 닫혀 있으면 `undefined`. */
	panelKey: string | undefined;
	/** 폼 미리보기가 열려 있으면 그것을 여닫는 버튼. */
	previewButton: RefObject<HTMLElement | null> | undefined;
	/** 화면 틀의 패널 자리가 열려 있는지. 좁은 창에서는 그 자리까지 닫혀야 목록이 다시 초점을 받는다. */
	isShellOpen: boolean;
}) {
	const listRef = useRef<HTMLDivElement>(null);
	// Safari는 누른 버튼에 초점을 주지 않아 `activeElement`로는 무엇을 눌렀는지 알 수 없다.
	const pressed = useRef<HTMLElement | null>(null);
	const opener = useRef<HTMLElement | null>(null);

	useEffect(() => {
		if (panelKey === undefined) return;
		const row = pressed.current ?? listRef.current?.querySelector<HTMLElement>('[aria-current="true"]') ?? null;
		opener.current = previewButton ? previewButton.current : row;
		pressed.current = null;
	}, [panelKey, previewButton]);

	useEffect(() => {
		if (!isShellOpen) return;
		return () => {
			const active = document.activeElement;
			// 나가기나 삭제를 물은 확인 창은 닫히는 동안 아직 초점을 쥐고 있고, 돌려줄 곳이던 패널은 이미 사라졌다.
			if (active !== document.body && !active?.closest('[role="alertdialog"]')) return;
			const last = [...(listRef.current?.querySelectorAll("button") ?? [])].at(-1);
			(opener.current?.isConnected ? opener.current : last)?.focus();
		};
	}, [isShellOpen]);

	/** 목록을 감싼 상자에 그대로 넘긴다. */
	return {
		ref: listRef,
		onClickCapture: (event: MouseEvent) => {
			pressed.current = (event.target as Element).closest("button");
		},
	};
}
